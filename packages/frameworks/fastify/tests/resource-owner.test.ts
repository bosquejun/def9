import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  definePermissions,
  resource,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineResourcePolicy,
  defineServerModule,
} from "@def9/core/server"
import { mountFastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { sqlite } from "@def9/sqlite"
import fastify from "fastify"
import { z } from "zod"

const Link = defineEntity({
  schema: { url: z.string(), title: z.string() },
  idPrefix: "lnk",
})
const SignedLink = defineEntity({
  schema: { url: z.string(), title: z.string(), ownerId: z.string() },
  idPrefix: "lnk",
})
const permissions = definePermissions({
  moderate: { description: "Read and remove anyone's links" },
})

/** One table served twice: `own` keeps the owner on the server, `signed` shows it. */
const links = defineModule({
  id: "links",
  contract: defineContract({
    entity: Link,
    permissions,
    operations: {
      own: resource(Link, { ownedBy: "ownerId" }),
      signed: resource(SignedLink, { ownedBy: "ownerId" }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": {
        async up(db) {
          await db.schema
            .createTable("links")
            .$call(addEntityColumns)
            .addColumn("url", "text", (column) => column.notNull())
            .addColumn("title", "text", (column) => column.notNull())
            .addColumn("ownerId", "text", (column) => column.notNull())
            .addUniqueConstraint("owner_url", ["ownerId", "url"])
            .execute()
        },
      } satisfies Migration,
    },
  }),
})
const model = defineModel(links, {
  columns: { ownerId: z.string() },
  unique: [["ownerId", "url"]],
})
const handlers = defineHandlers(links, {
  own: {
    model,
    policy: defineResourcePolicy(links, "own", {
      scope: async ({ authUser, can }) =>
        (await can(permissions.moderate)) ? true : { ownerId: authUser.id },
      can: { update: ({ row, authUser }) => row.ownerId === authUser.id },
    }),
  },
  signed: {
    model,
    policy: defineResourcePolicy(links, "signed", {
      scope: async ({ authUser, can }) =>
        (await can(permissions.moderate)) ? true : { ownerId: authUser.id },
      can: { update: ({ row, authUser }) => row.ownerId === authUser.id },
    }),
  },
})

// NanoIDs have no colon, so a response only has these if it shows the owner.
const ann = "user:ann"
const ben = "user:ben"
const kinds = [
  { name: "own", shown: false },
  { name: "signed", shown: true },
] as const

/** Serves the links on in-memory SQLite. The authorization header names the caller. */
async function start(t: TestContext) {
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write() {} }),
      database: sqlite({ filename: ":memory:" }),
      modules: [
        defineServerModule(links, {
          auth: {
            resolve: ({ authorization }) =>
              authorization ? { id: authorization } : null,
            hasPermission: ({ id }) => id === "moderator",
          },
        }),
      ],
    }),
    handlers
  )
  await app.start()
  const adapter = createRestAdapter(app.modules[0])
  const server = mountFastify(fastify(), adapter)
  t.after(async () => {
    await server.close()
    await app.close()
  })
  async function call(
    caller: string,
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    payload?: object
  ) {
    const response = await server.inject({
      method,
      url: `/api/v1/links/${path}`,
      payload,
      headers: { authorization: caller },
    })
    const { data, error } = response.json()
    return { status: response.statusCode, text: response.body, data, error }
  }
  return { call, adapter }
}

for (const { name, shown } of kinds) {
  const kind = shown ? "a public" : "a private"

  test(`${kind} owner is the caller, and only shows when the entity has it`, async (t) => {
    const { call } = await start(t)
    const link = { url: "https://def9.dev", title: "Def9" }
    const created = await call(ann, "POST", name, link)
    assert.equal(created.status, 201)
    const { id } = created.data
    const replies = [
      created,
      await call(ann, "GET", `${name}/${id}`),
      await call(ann, "GET", name),
      await call(ann, "GET", `${name}/get-many?ids=${id}`),
      await call(ann, "PATCH", `${name}/${id}`, { title: "Docs" }),
    ]
    for (const { status, text, data } of replies) {
      assert.ok(status < 300, text)
      const [row] = [data].flat()
      assert.deepEqual(
        Object.keys(row).sort(),
        ["createdAt", "id", "title", "updatedAt", "url"]
          .concat(shown ? "ownerId" : [])
          .sort()
      )
      assert.equal(text.includes(ann), shown)
    }
    // The other resource shows who owns the stored row.
    const stored = await call(ann, "GET", `signed/${id}`)
    assert.equal(stored.data.ownerId, ann)
  })

  test(`callers can't send ${kind} owner`, async (t) => {
    const { call } = await start(t)
    const link = { url: "/", title: "Mine" }
    const { data } = await call(ann, "POST", name, link)
    const forged = { ownerId: ben }
    for (const refused of [
      await call(ann, "POST", name, { ...link, url: "/new", ...forged }),
      await call(ann, "PATCH", `${name}/${data.id}`, forged),
    ]) {
      assert.equal(refused.status, 400)
      assert.equal(refused.error.code, "VALIDATION_FAILED")
    }
    assert.deepEqual((await call(ben, "GET", "signed")).data, [])
    const [kept, ...rest] = (await call(ann, "GET", "signed")).data
    assert.deepEqual([kept.ownerId, rest], [ann, []])
  })

  test(`a policy limits rows by ${kind} owner`, async (t) => {
    const { call } = await start(t)
    const link = { url: "/", title: "Ann's" }
    const { data } = await call(ann, "POST", name, link)
    const path = `${name}/${data.id}`

    assert.deepEqual((await call(ben, "GET", name)).data, [])
    const many = await call(ben, "GET", `${name}/get-many?ids=${data.id}`)
    assert.deepEqual(many.data, [])
    for (const hidden of [
      await call(ben, "GET", path),
      await call(ben, "PATCH", path, { title: "Taken" }),
      await call(ben, "DELETE", path),
    ]) {
      assert.deepEqual([hidden.status, hidden.error.code], [404, "NOT_FOUND"])
    }

    // A moderator reaches every row, but the rule still compares its owner.
    assert.equal((await call("moderator", "GET", path)).status, 200)
    const edit = { title: "Taken" }
    const refused = await call("moderator", "PATCH", path, edit)
    assert.deepEqual([refused.status, refused.error.code], [403, "FORBIDDEN"])
    assert.equal(refused.text.includes(ann), false)
    assert.equal((await call(ann, "PATCH", path, edit)).status, 200)
    assert.equal((await call("moderator", "DELETE", path)).status, 200)
  })

  test(`a value can be unique for each of ${kind} owner's rows`, async (t) => {
    const { call } = await start(t)
    const link = { url: "/", title: "Home" }
    assert.equal((await call(ann, "POST", name, link)).status, 201)
    assert.equal((await call(ben, "POST", name, link)).status, 201)
    const { status, error } = await call(ann, "POST", name, link)
    assert.deepEqual([status, error.code], [409, "ALREADY_EXISTS"])
    assert.deepEqual(error.details, {
      fields: shown ? ["ownerId", "url"] : ["url"],
    })
  })
}

test("OpenAPI only describes an owner that responses show", async (t) => {
  const { adapter } = await start(t)
  const document = JSON.stringify(createOpenApiDocument([adapter]))
  const schemas: Record<string, unknown> =
    JSON.parse(document).components.schemas
  const withOwner = Object.keys(schemas).filter((name) =>
    JSON.stringify(schemas[name]).includes("ownerId")
  )
  assert.deepEqual(withOwner.sort(), [
    "links.signed.create.Response",
    "links.signed.get.Response",
    "links.signed.getMany.Response",
    "links.signed.list.Response",
    "links.signed.update.Response",
  ])
  assert.doesNotMatch(JSON.stringify(JSON.parse(document).paths), /ownerId/)
})
