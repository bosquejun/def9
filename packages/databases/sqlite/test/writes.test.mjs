import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { sqlite, sqliteDb } from "@def9/sqlite"
import {
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  mutation,
  successOutput,
} from "def9"
import { addEntityColumns } from "def9/migrations"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineService,
} from "def9/server"
import { z } from "zod"

const Note = defineEntity({ schema: { body: z.string() }, idPrefix: "nte" })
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
            .execute()
        },
      },
    },
  }),
})
const notesModel = defineModel(notes)
const notesService = defineService(notes, {
  setup: ({ model }) => model(notesModel),
})

test("module migrations run in their own ledger and model writes create, update, and delete rows", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-writes-"))
  const filename = join(directory, "app.sqlite")
  const results = []
  const handlers = defineHandlers(notes, {
    async write({ use }) {
      const rows = use(notesService)
      const created = await rows.create({ body: "first" })
      results.push(created)
      results.push(await rows.update(created.id, { body: "edited" }))
      results.push(
        await rows.findById(created.id, { select: ["body", "updatedAt"] })
      )
      results.push(await rows.delete(created.id))
      results.push(await rows.delete(created.id))
      results.push(await rows.update(created.id, { body: "gone" }))
      await assert.rejects(rows.update(created.id, { id: "nte_x" }))
      await assert.rejects(rows.create({ body: 1 }))
      return { success: true }
    },
  })
  try {
    for (let run = 0; run < 2; run++) {
      const app = createApp(
        defineConfig({ database: sqlite({ filename }), modules: [notes] }),
        handlers
      )
      await app.start()
      if (run === 0) {
        assert.equal((await app.modules[0].invoke("write", {})).kind, "success")
      }
      await app.close()
    }
    const [created, updated, read, deleted, again, missing] = results
    assert.match(created.id, /^nte_/)
    assert.equal(created.createdAt, created.updatedAt)
    assert.deepEqual(
      [updated, deleted, again, missing],
      [true, true, false, false]
    )
    assert.equal(read.body, "edited")

    const connection = await sqlite({ filename }).open()
    try {
      const ledger = await sqliteDb(connection)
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
    defineHandlers(notes, { write: () => ({ success: true }) })
  )
  await assert.rejects(app.start(), {
    message:
      "Module notes has migrations and requires a migration-capable database",
  })
})
