import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  mutation,
  resource,
  successOutput,
} from "@def9/core"
import { addEntityColumns } from "@def9/core/migrations"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineResourcePolicy,
  defineService,
} from "@def9/core/server"
import { sqliteDatabase, sqliteDb } from "@def9/sqlite"
import { z } from "zod"

const Post = defineEntity({
  schema: {
    title: z.string(),
    published: z.boolean().default(false),
    meta: z
      .object({ tags: z.array(z.string()), note: z.string().nullable() })
      .nullable()
      .default(null),
  },
})
const posts = defineModule({
  id: "post",
  contract: defineContract({
    entity: Post,
    operations: {
      items: resource(Post, { auth: "public" }),
      check: mutation({
        auth: "public",
        input: z.object({}),
        output: successOutput,
      }),
    },
  }),
})
const postModel = defineModel(posts, {
  columns: {
    dueAt: z.date().default(new Date(0)),
    seenAt: z.date().nullable().default(null),
    extra: z.json().default("text"),
    mixed: z.union([z.string(), z.boolean()]).default("text"),
  },
})
const service = defineService(posts, {
  setup: ({ model }) => model(postModel),
})

// ReturnType<> gives any for a function that takes never.
type Rows = (typeof service)["setup"] extends (context: never) => infer Instance
  ? Instance
  : never
type Stored = { posts: Record<string, unknown> & { id: string } }

/** Runs a check inside an operation, with the table the model needs. */
async function withRows(
  t: TestContext,
  check: (rows: Rows, db: ReturnType<typeof sqliteDb<Stored>>) => Promise<void>
) {
  let failure: unknown
  let db!: ReturnType<typeof sqliteDb<Stored>>
  const app = createApp(
    defineConfig({
      modules: [posts],
      database: sqliteDatabase({
        filename: ":memory:",
        migrations: {
          getMigrations: async () => ({
            "0001_init": {
              up: (schema) =>
                schema.schema
                  .createTable("posts")
                  .$call(addEntityColumns)
                  .addColumn("title", "text")
                  .addColumn("published", "integer")
                  .addColumn("meta", "text")
                  .addColumn("dueAt", "text")
                  .addColumn("seenAt", "text")
                  .addColumn("extra", "text")
                  .addColumn("mixed", "text")
                  .execute(),
            },
          }),
        },
      }),
      setup: ({ database }) => {
        db = sqliteDb<Stored>(database)
        return [
          defineHandlers(posts, {
            items: {
              model: postModel,
              policy: defineResourcePolicy(posts, "items", {
                scope: () => ({ published: true }),
              }),
            },
            async check({ use }) {
              try {
                await check(use(service), db)
              } catch (error) {
                failure = error
              }
              return { success: true as const }
            },
          }),
        ]
      },
    })
  )
  t.after(() => app.close())
  await app.start()
  await app.api(posts).asSystem("test").check({})
  if (failure) throw failure
  return app
}

const day = (number: number) => new Date(Date.UTC(2026, 0, number, 9, 30, 1, 5))

test("booleans, dates and JSON come back as they were written", async (t) => {
  await withRows(t, async (rows, db) => {
    const meta = { tags: ["a", "it's"], note: null }
    const created = await rows.create({
      title: "First",
      published: true,
      meta,
      dueAt: day(1),
    })
    const select = [
      "published",
      "meta",
      "dueAt",
      "seenAt",
      "extra",
      "mixed",
    ] as const
    const read = () => rows.findById(created.id, { select })
    const expected = {
      published: true,
      meta,
      dueAt: day(1),
      seenAt: null,
      extra: "text",
      mixed: "text",
    }
    assert.deepEqual(await read(), expected)
    const stored = await db
      .selectFrom("posts")
      .select([...select])
      .executeTakeFirstOrThrow()
    assert.deepEqual(
      { ...stored },
      {
        published: 1,
        meta: JSON.stringify(meta),
        dueAt: "2026-01-01T09:30:01.005Z",
        seenAt: null,
        extra: '"text"',
        mixed: "text",
      }
    )

    await rows.update(created.id, {
      published: false,
      meta: null,
      seenAt: day(2),
      extra: [1, { deep: null }],
    })
    assert.deepEqual(await read(), {
      ...expected,
      published: false,
      meta: null,
      seenAt: day(2),
      extra: [1, { deep: null }],
    })
    // JSON's own null and the database's are one value to a nullable field.
    await rows.update(created.id, { extra: null })
    assert.equal((await read())?.extra, null)
  })
})

test("filters and sorting compare stored values", async (t) => {
  await withRows(t, async (rows) => {
    for (const [title, published, date] of [
      ["a", true, 3],
      ["b", false, 1],
      ["c", true, 2],
      ["d", false, 2],
    ] as const) {
      await rows.create({ title, published, dueAt: day(date) })
    }
    type Find = {
      where?: Condition | readonly Condition[]
      orderBy?: readonly [readonly ["title" | "dueAt", "asc"]]
      after?: [Date]
    }
    type Condition =
      | readonly ["published", boolean | readonly boolean[]]
      | readonly ["dueAt", Date | readonly Date[]]
    const titles = async (options: Find) => {
      const found = await rows.findMany({
        orderBy: [["title", "asc"]],
        ...options,
        select: ["title"],
      })
      return found.map(({ title }) => title).join("")
    }
    assert.equal(await titles({ where: ["published", true] }), "ac")
    assert.equal(await titles({ where: ["published", [true, false]] }), "abcd")
    assert.equal(await titles({ where: ["dueAt", day(2)] }), "cd")
    assert.equal(
      await titles({
        where: [
          ["dueAt", [day(1), day(2)]],
          ["published", false],
        ],
      }),
      "bd"
    )
    assert.equal(
      await titles({ orderBy: [["dueAt", "asc"]], after: [day(2)] }),
      "a"
    )

    for (const [column, expected] of [
      ["dueAt", ["b", "cd", "a"]],
      ["published", ["bd", "ac"]],
    ] as const) {
      const seen: string[] = []
      let cursor: [string | number, string] | undefined
      do {
        const page = await rows.findMany({
          select: ["title"],
          orderBy: [[column, "asc"]],
          pagination: { limit: 1, cursor },
        })
        seen.push(page.data[0].title)
        const next = page.pagination.nextCursor
        cursor = next
          ? JSON.parse(Buffer.from(next, "base64url").toString())
          : undefined
      } while (cursor)
      // Ties come in ID order, which is random.
      let at = 0
      for (const group of expected) {
        const part = seen.slice(at, (at += group.length))
        assert.equal(part.sort().join(""), group)
      }
      assert.equal(seen.length, 4)
    }

    const [first] = await rows.findMany({ select: ["id"], limit: 1 })
    await assert.rejects(
      // @ts-expect-error A boolean column compares only with booleans.
      rows.update(first.id, { title: "x" }, { where: ["published", "yes"] })
    )
  })
})

test("values that could not be read back are refused", async (t) => {
  await withRows(t, async (rows, db) => {
    await assert.rejects(
      rows.create({ title: "x", mixed: true }),
      /posts\.mixed has a type Def9 can't store/
    )
    await assert.rejects(
      rows.create({ title: "x", dueAt: new Date(Date.UTC(12026, 0)) }),
      /years 0 to 9999/
    )
    const { id } = await rows.create({ title: "x" })
    for (const [column, value, message] of [
      ["meta", "{", /posts\.meta holds a value that isn't json/],
      ["published", 2, /expected boolean/],
      ["dueAt", "2026-01-01 00:00:00", /expected date/],
    ] as const) {
      await db
        .updateTable("posts")
        .set({ [column]: value })
        .execute()
      await assert.rejects(rows.findById(id, { select: [column] }), message)
    }
  })
})

test("a resource serves these fields and its policy can scope by a boolean", async (t) => {
  const app = await withRows(t, async () => {})
  const { items } = app.api(posts).asSystem("test")
  const meta = { tags: ["x"], note: "n" }
  const { data: shown } = await items.create({
    title: "Shown",
    published: true,
    meta,
  })
  const { data: hidden } = await items.create({ title: "Hidden" })
  assert.deepEqual((await items.list()).data, [shown])
  assert.deepEqual((await items.get({ id: shown.id })).data.meta, meta)
  await assert.rejects(items.get({ id: hidden.id }))
})
