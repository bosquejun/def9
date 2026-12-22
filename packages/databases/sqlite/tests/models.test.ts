import assert from "node:assert/strict"
import { test } from "node:test"

import { defineConfig, defineContract, defineModule, query } from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineService,
} from "@def9/core/server"
import { sqliteDatabase } from "@def9/sqlite"
import { z } from "zod"

test("model reads use the declared primary key for paging and single-row lookups", async () => {
  const module = defineModule({
    id: "feedback",
    contract: defineContract({
      operations: {
        title: query({
          auth: "public",
          input: z.object({ id: z.string() }),
          output: z.strictObject({
            item: z.object({ title: z.string() }).nullable(),
          }),
        }),
        titles: query({
          auth: "public",
          paginate: true,
          output: z.strictObject({ title: z.string() }).array(),
        }),
      },
    }),
  })
  const items = defineModel(module, {
    name: "items",
    schema: z.object({
      entry_key: z.string(),
      title: z.string(),
      votes: z.int(),
    }),
    primaryKey: { column: "entry_key" },
  })
  const service = defineService(module, {
    setup: ({ model }) => ({
      get(id: string) {
        return model(items)
          .findById(id, { select: ["title"] })
          .then((item) => ({ item }))
      },
      list({
        pagination,
      }: {
        pagination: { limit: number; cursor?: [string | number, string] }
      }) {
        return model(items).findMany({
          select: ["title"],
          orderBy: [["votes", "desc"]],
          pagination,
        })
      },
    }),
  })
  const app = createApp(
    defineConfig({
      modules: [module],
      database: sqliteDatabase({
        filename: ":memory:",
        migrations: {
          async getMigrations() {
            return {
              "0001_init": {
                async up(db) {
                  await db.schema
                    .createTable("feedback__items")
                    .addColumn("entry_key", "text", (column) =>
                      column.primaryKey()
                    )
                    .addColumn("title", "text")
                    .addColumn("votes", "integer")
                    .execute()
                  await db
                    .insertInto("feedback__items")
                    .values([
                      { entry_key: "b", title: "Second", votes: 2 },
                      { entry_key: "a", title: "First", votes: 2 },
                      { entry_key: "c", title: "Third", votes: 1 },
                    ])
                    .execute()
                },
              },
            }
          },
        },
      }),
      setup: () => [
        defineHandlers(module, {
          title: ({ input, use }) => use(service).get(input.id),
          titles: ({ input, use }) => use(service).list(input),
        }),
      ],
    })
  )
  try {
    await app.start()
    const [runner] = app.modules
    assert.deepEqual(await runner.invoke("title", { id: "b" }), {
      kind: "success",
      data: { item: { title: "Second" } },
    })
    assert.deepEqual(await runner.invoke("title", { id: "missing" }), {
      kind: "success",
      data: { item: null },
    })
    let cursor
    for (const [index, title] of ["First", "Second", "Third"].entries()) {
      const result = await runner.invoke("titles", { limit: 1, cursor })
      assert.equal(result.kind, "success")
      assert.deepEqual(result.data, [{ title }])
      assert.ok(result.meta)
      const { hasMore, nextCursor } = result.meta.pagination
      assert.equal(hasMore, index < 2)
      if (hasMore) assert.equal(typeof nextCursor, "string")
      else assert.equal(nextCursor, null)
      cursor = nextCursor
    }
  } finally {
    await app.close()
  }
})
