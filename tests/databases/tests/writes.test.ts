import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  mutation,
  successOutput,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineService,
  UniqueConflictError,
} from "@def9/core/server"
import { testDatabase, testDb } from "@def9/test-support"
import { z } from "zod"

const Note = defineEntity({
  schema: { body: z.string(), stars: z.number().int().default(0) },
  idPrefix: "nte",
})
const notes = defineModule({
  id: "notes",
  contract: defineContract({
    entity: Note,
    operations: {
      write: mutation({
        auth: "public",
        input: z.object({}),
        output: successOutput,
      }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("notes")
            .$call(addEntityColumns)
            .addColumn("body", "text", (column) => column.notNull())
            .addColumn("stars", "integer", (column) => column.notNull())
            .execute()
        },
      } satisfies Migration,
    },
  }),
})
const notesModel = defineModel(notes)
const notesService = defineService(notes, {
  setup: ({ model }) => model(notesModel),
})

test("module migrations run in their own ledger and model writes create, update, and delete rows", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-writes-"))

  const handlers = defineHandlers(notes, {
    async write({ use }) {
      const rows = use(notesService)
      const created = await rows.create({ body: "first", stars: 3 })
      assert.equal(
        await rows.update(
          created.id,
          { body: "no" },
          { where: ["body", "other"] }
        ),
        false
      )
      const updated = await rows.update(created.id, { body: "edited" })
      const read = await rows.findById(created.id, {
        select: ["body", "stars", "updatedAt"],
      })
      await assert.rejects(
        rows.create({ id: created.id, body: "same ID" }),
        (error) =>
          error instanceof UniqueConflictError && error.table === "notes"
      )
      const deleted = await rows.delete(created.id)
      const again = await rows.delete(created.id)
      const missing = await rows.update(created.id, { body: "gone" })
      assert.match(created.id, /^nte_/)
      assert.equal(created.createdAt, created.updatedAt)
      assert.deepEqual(
        [updated, deleted, again, missing],
        [true, true, false, false]
      )
      assert.equal(read?.body, "edited")
      // An update leaves a column with a default alone unless it is given.
      assert.equal(read?.stars, 3)
      // @ts-expect-error Runtime validation also rejects attempts to change the ID.
      await assert.rejects(rows.update(created.id, { id: "nte_x" }))
      // @ts-expect-error Runtime validation also rejects a number in the body column.
      await assert.rejects(rows.create({ body: 1 }))
      return { success: true as const }
    },
  })
  try {
    for (let run = 0; run < 2; run++) {
      const app = createApp(
        defineConfig({
          database: testDatabase({ directory }),
          modules: [notes],
        }),
        handlers
      )
      await app.start()
      if (run === 0) {
        assert.equal((await app.modules[0].invoke("write", {})).kind, "success")
      }
      await app.close()
    }
    const connection = await testDatabase({ directory }).open()
    try {
      const ledger = await testDb<{
        def9_module_notes_migrations: { name: string }
      }>(connection)
        .selectFrom("def9_module_notes_migrations")
        .select("name")
        .execute()
      assert.deepEqual(
        ledger.map(({ name }) => name),
        ["0001_init"]
      )
    } finally {
      await connection.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test("a module with migrations needs a migration-capable database", async () => {
  const app = createApp(
    defineConfig({ modules: [notes] }),
    defineHandlers(notes, { write: () => ({ success: true as const }) })
  )
  await assert.rejects(app.start(), {
    message:
      "Module notes has migrations and requires a migration-capable database",
  })
})
