import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  resource,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import { createApp, defineHandlers, defineModel, fk } from "@def9/core/server"
import { mountFastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { sqlite } from "@def9/sqlite"
import fastify from "fastify"
import { z } from "zod"

const Topic = defineEntity({ schema: { name: z.string() }, idPrefix: "top" })
const Post = defineEntity({
  schema: { slug: z.string(), lang: z.string(), topicId: z.string() },
  idPrefix: "pst",
})
const blog = defineModule({
  id: "blog",
  contract: defineContract({
    operations: {
      topics: resource(Topic, { auth: "public" }),
      posts: resource(Post, { auth: "public" }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("blog__topics")
            .$call(addEntityColumns)
            .addColumn("name", "text", (column) => column.notNull())
            .addColumn("secret", "text", (column) => column.notNull().unique())
            .execute()
          await db.schema
            .createTable("blog__posts")
            .$call(addEntityColumns)
            .addColumn("slug", "text", (column) => column.notNull())
            .addColumn("lang", "text", (column) => column.notNull())
            .addColumn("topicId", "text", (column) =>
              column
                .notNull()
                .references("blog__topics.id")
                .onDelete("restrict")
            )
            .addUniqueConstraint("slug_lang", ["slug", "lang"])
            .execute()
        },
      } satisfies Migration,
    },
  }),
})

let secret = "first"
const topics = defineModel(blog, {
  name: "topics",
  primaryKey: { column: "id", prefix: "top" },
  schema: Topic.extend({ secret: z.string().default(() => secret) }),
  unique: ["secret"],
})
const posts = defineModel(blog, {
  name: "posts",
  primaryKey: { column: "id", prefix: "pst" },
  schema: Post,
  foreignKeys: { topicId: fk(topics) },
  unique: [["slug", "lang"]],
})

async function start(t: TestContext) {
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write() {} }),
      database: sqlite({ filename: ":memory:" }),
      modules: [blog],
    }),
    defineHandlers(blog, {
      topics: { model: topics },
      posts: { model: posts },
    })
  )
  await app.start()
  const adapter = createRestAdapter(app.modules[0])
  const server = mountFastify(fastify(), adapter)
  t.after(async () => {
    await server.close()
    await app.close()
  })
  async function call(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    payload?: object
  ) {
    const response = await server.inject({
      method,
      url: `/api/v1/blogs/${path}`,
      payload,
    })
    const { data, error } = response.json()
    return { status: response.statusCode, text: response.body, data, error }
  }
  return { call, adapter }
}

test("a resource explains the writes its keys refuse", async (t) => {
  const { call } = await start(t)
  const topic = (await call("POST", "topics", { name: "News" })).data
  const post = { slug: "hello", lang: "en", topicId: topic.id }

  const created = await Promise.all(
    Array.from({ length: 4 }, () => call("POST", "posts", post))
  )
  assert.deepEqual(
    created.map(({ status }) => status).sort(),
    [201, 409, 409, 409]
  )
  for (const { status, error } of created) {
    if (status === 201) continue
    assert.equal(error.code, "ALREADY_EXISTS")
    assert.deepEqual(error.details, { fields: ["slug", "lang"] })
  }

  const other = await call("POST", "posts", { ...post, lang: "de" })
  assert.equal(other.status, 201)
  const path = `posts/${other.data.id}`
  const renamed = await call("PATCH", path, { lang: "en" })
  assert.deepEqual(
    [renamed.status, renamed.error.code],
    [409, "ALREADY_EXISTS"]
  )

  for (const refused of [
    await call("POST", "posts", { ...post, slug: "new", topicId: "top_none" }),
    await call("PATCH", path, { topicId: "top_none" }),
  ]) {
    assert.equal(refused.status, 422)
    assert.equal(refused.error.code, "INVALID_REFERENCE")
    assert.doesNotMatch(refused.text, /blog__|sqlite|constraint/i)
  }
  assert.deepEqual((await call("GET", path)).data, other.data)

  const removed = await call("DELETE", `topics/${topic.id}`)
  assert.deepEqual([removed.status, removed.error.code], [409, "IN_USE"])
  for (const { id } of (await call("GET", "posts")).data) {
    assert.equal((await call("DELETE", `posts/${id}`)).status, 200)
  }
  assert.equal((await call("DELETE", `topics/${topic.id}`)).status, 200)
})

test("a conflict on a server-only column doesn't name it", async (t) => {
  const { call } = await start(t)
  secret = "same"
  assert.equal((await call("POST", "topics", { name: "A" })).status, 201)
  const refused = await call("POST", "topics", { name: "B" })
  assert.equal(refused.status, 409)
  assert.deepEqual(refused.error.details, { fields: [] })
  assert.doesNotMatch(refused.text, /secret|same|blog__/)
})

test("OpenAPI documents the refusals on the writes that can have them", async (t) => {
  const { adapter } = await start(t)
  const document = JSON.parse(JSON.stringify(createOpenApiDocument([adapter])))
  const statuses = (path: string, method: string) =>
    Object.keys(
      document.paths[`/api/v1/blogs/${path}`][method].responses
    ).filter((status) => status === "409" || status === "422")
  assert.deepEqual(statuses("posts", "post"), ["409", "422"])
  assert.deepEqual(statuses("posts/{id}", "patch"), ["409", "422"])
  assert.deepEqual(statuses("posts/{id}", "delete"), ["409"])
  assert.deepEqual(statuses("posts/{id}", "get"), [])
  assert.deepEqual(statuses("posts", "get"), [])
})
