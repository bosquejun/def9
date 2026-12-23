import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineModule,
  mutation,
  successOutput,
} from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineService,
} from "@def9/core/server"
import { z, ZodError } from "zod"

const bookmarks = defineModule({
  id: "bookmarks",
  contract: defineContract({
    operations: {
      check: mutation({
        auth: "public",
        input: z.object({}),
        output: successOutput,
      }),
    },
  }),
})
const schema = z.object({ title: z.string() })
const bookmarksModel = defineModel(bookmarks, { schema, idPrefix: "bmk" })
const tenantModel = defineModel(bookmarks, {
  name: "shared",
  schema: schema.extend({ id: z.string().startsWith("shr_") }),
  primaryKey: { column: "id" },
  tenant: true,
})
const rowsService = defineService(bookmarks, {
  setup: ({ model }) => ({
    rows: model(bookmarksModel),
    shared: model(tenantModel),
  }),
})
type Rows = (typeof rowsService)["setup"] extends (context: never) => infer Rows
  ? Rows
  : never

/** Runs the check in a service whose database would match every query it gets. */
async function withRows(check: (rows: Rows) => Promise<void>) {
  const queries: string[] = []
  const app = createApp(
    defineConfig({
      modules: [bookmarks],
      database: {
        open: () => ({
          close() {},
          findMany() {
            queries.push("findMany")
            return [{ title: "Stored" }]
          },
          insert() {},
          update() {
            queries.push("update")
            return 1
          },
          delete() {
            queries.push("delete")
            return 1
          },
        }),
      },
    }),
    defineHandlers(bookmarks, {
      async check({ use }) {
        await check(use(rowsService))
        return { success: true as const }
      },
    })
  )
  await app.start()
  try {
    await app.api(bookmarks).asSystem("test").check({})
  } finally {
    await app.close()
  }
  return queries
}

const select = ["title"] as const
const malformed = ["nope", "", "bmk_short", "usr_V1StGXR8_Z5jdHi6B-myT"]

test("an ID in the wrong format is a missing row and never reaches the database", async () => {
  const queries = await withRows(async ({ rows }) => {
    for (const id of malformed) {
      assert.equal(await rows.findById(id, { select }), null, id)
      assert.equal(await rows.update(id, { title: "New" }), false, id)
      assert.equal(await rows.delete(id), false, id)
    }
  })
  assert.deepEqual(queries, [])
})

test("an ID in the right format still reaches the database", async () => {
  const id = bookmarksModel.createId()
  const queries = await withRows(async ({ rows }) => {
    assert.deepEqual(await rows.findById(id, { select }), { title: "Stored" })
    assert.equal(await rows.update(id, { title: "New" }), true)
    assert.equal(await rows.delete(id), true)
  })
  assert.deepEqual(queries, ["findMany", "update", "delete"])
})

test("mistakes in the code throw whatever the ID's format", async () => {
  const queries = await withRows(async ({ rows, shared }) => {
    for (const id of ["nope", bookmarksModel.createId()]) {
      for (const where of [
        ["title", 1],
        ["unknown", "a"],
      ] as const) {
        // @ts-expect-error The condition doesn't match the model.
        await assert.rejects(rows.findById(id, { select, where }), ZodError)
        await assert.rejects(
          // @ts-expect-error The condition doesn't match the model.
          rows.update(id, { title: "New" }, { where }),
          ZodError
        )
        // @ts-expect-error The condition doesn't match the model.
        await assert.rejects(rows.delete(id, { where }), ZodError)
      }
      // @ts-expect-error The model has no such column.
      await assert.rejects(rows.findById(id, { select: ["nope"] }), ZodError)
      // @ts-expect-error The column holds text.
      await assert.rejects(rows.update(id, { title: 1 }), ZodError)
    }
    for (const id of [undefined, null, {}, [bookmarksModel.createId()]]) {
      // @ts-expect-error An ID is a string or a number.
      await assert.rejects(rows.findById(id, { select }), ZodError)
      // @ts-expect-error An ID is a string or a number.
      await assert.rejects(rows.update(id, { title: "New" }), ZodError)
      // @ts-expect-error An ID is a string or a number.
      await assert.rejects(rows.delete(id), ZodError)
    }
    const outside = /this call runs outside one/
    for (const id of ["nope", "shr_1"]) {
      await assert.rejects(shared.findById(id, { select }), outside)
      await assert.rejects(shared.update(id, { title: "New" }), outside)
      await assert.rejects(shared.delete(id), outside)
    }
  })
  assert.deepEqual(queries, [])
})
