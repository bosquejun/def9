import assert from "node:assert/strict"
import { test } from "node:test"

import {
  createId,
  defineConfig,
  defineContract,
  defineModule,
  id,
  mutation,
  query,
} from "def9"
import {
  createApp,
  createModuleRunner,
  defineHandlers,
  defineModel,
  defineServerModule,
  defineService,
} from "def9/server"
import { z, ZodError } from "zod"

const getTop = query({
  auth: "public",
  input: z.object({ limit: z.coerce.number().int().min(1).max(10).default(2) }),
  output: z.array(z.object({ title: z.string() })),
})

const feedback = defineModule({
  id: "feedback",
  contract: defineContract({ operations: { getTop } }),
})

const records = [
  { title: "Dark mode", internalId: "draft-1" },
  { title: "CSV export", internalId: "draft-2" },
]
const handlers = defineHandlers(feedback, {
  getTop: ({ input }) => records.slice(0, input.limit),
})
const runner = createModuleRunner(feedback, handlers)

test("runs the operation in process with parsed input and projected output", async () => {
  assert.deepEqual(runner.operationNames, ["getTop"])
  assert.deepEqual(await runner.invoke("getTop", { limit: "1" }), {
    kind: "success",
    data: [{ title: "Dark mode" }],
  })
  assert.deepEqual(await runner.invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "Dark mode" }, { title: "CSV export" }],
  })
})

test("rejects invalid input before invoking the handler", async () => {
  let calls = 0
  const runner = createModuleRunner(
    feedback,
    defineHandlers(feedback, {
      getTop: () => {
        calls++
        return []
      },
    })
  )
  const result = await runner.invoke("getTop", { limit: 11 })
  assert.equal(result.kind, "invalid_input")
  assert.deepEqual(result.issues[0].path, ["limit"])
  assert.equal(calls, 0)
})

test("returns a transport-independent result for an unknown operation", async () => {
  assert.deepEqual(await runner.invoke("unknown", {}), { kind: "not_found" })
})

test("rejects output that fails the operation schema", async () => {
  const runner = createModuleRunner(
    feedback,
    defineHandlers(feedback, {
      getTop: async () => [{ internalId: "private" }],
    })
  )
  await assert.rejects(() => runner.invoke("getTop", {}), ZodError)
})

test("rejects missing, duplicate, or cross-module handlers at startup", () => {
  assert.throws(() => createModuleRunner(feedback), /Missing handler/)
  assert.throws(
    () => createModuleRunner(feedback, handlers, handlers),
    /Duplicate handler/
  )
  assert.throws(
    () => createModuleRunner({ ...feedback }, handlers),
    /Expected handlers defined for module/
  )
})

test("query validates auth and requires real Zod input and output schemas", () => {
  assert.throws(() => query({ ...getTop, auth: "user" }), ZodError)
  assert.throws(() => query({ ...getTop, output: undefined }), ZodError)
  assert.throws(
    () => query({ ...getTop, input: { safeParseAsync: () => {} } }),
    ZodError
  )
})

test("mutations validate definitions and share the operation runner", async () => {
  const input = z.object({ title: z.string().trim().min(1) })
  const output = z.object({ title: z.string() })
  const create = mutation({ auth: "public", input, output })
  const change = mutation({ ...create, method: "PATCH" })
  assert.equal(create.method, "POST")
  assert.throws(() => mutation({ ...create, method: "GET" }), ZodError)
  assert.throws(() => mutation({ ...create, input: {} }), ZodError)
  const module = defineModule({
    id: "feedback",
    contract: defineContract({ operations: { create, change } }),
  })
  let calls = 0
  const write = ({ input }) => {
    calls++
    return { title: input.title, internal: true }
  }
  const runner = createModuleRunner(
    module,
    defineHandlers(module, { create: write, change: write })
  )
  assert.equal(runner.operationMethod("change"), "PATCH")
  assert.equal(
    (await runner.invoke("create", { title: "  " })).kind,
    "invalid_input"
  )
  assert.equal(calls, 0)
  assert.deepEqual(await runner.invoke("create", { title: "  Export " }), {
    kind: "success",
    data: { title: "Export" },
  })
})

test("defineContract validates operation names and definitions immediately", () => {
  assert.throws(
    () => defineContract({ operations: { "a/b": getTop } }),
    ZodError
  )
  assert.throws(
    () =>
      defineContract({ operations: { getTop: { ...getTop, auth: "user" } } }),
    ZodError
  )
})

test("defineModule validates its identifier and nested contract immediately", () => {
  assert.throws(() => defineModule({ ...feedback, id: ".." }), ZodError)
  assert.throws(() => defineModule({ ...feedback, contract: {} }), ZodError)
  const contract = defineContract({
    operations: { getTop: query({ ...getTop, collection: true }) },
  })
  assert.equal(defineModule({ ...feedback, contract }).id, "feedback")
  assert.throws(
    () => query({ ...getTop, collection: true, singleton: true }),
    ZodError
  )
})

test("module identity is optional and validates names and prefixes", () => {
  assert.equal(feedback.identity, undefined)
  const identity = {
    singular: "item",
    plural: "feedback-items",
    idPrefix: "fbi",
  }
  assert.deepEqual(defineModule({ ...feedback, identity }).identity, identity)
  assert.throws(
    () =>
      defineModule({
        ...feedback,
        identity: { ...identity, plural: "feedbackItems" },
      }),
    ZodError
  )
  assert.throws(
    () =>
      defineModule({
        ...feedback,
        identity: { ...identity, idPrefix: "fbi_" },
      }),
    ZodError
  )
})

test("models derive table and key names from module identity and generate NanoIDs", () => {
  const module = defineModule({
    ...feedback,
    identity: {
      singular: "roadmap-item",
      plural: "roadmap-items",
      idPrefix: "fbi",
    },
  })
  const schema = z.object({ title: z.string() })
  const model = defineModel(module, { schema })

  const key = model.createId()
  assert.equal(model.module, module)
  assert.equal(model.name, "roadmap-items")
  assert.equal(model.table, "roadmap_items")
  const defaultModel = defineModel(feedback, { schema })
  assert.equal(defaultModel.table, "feedbacks")
  assert.equal(defaultModel.primaryKey.column, "feedback_id")
  const custom = defineModel(feedback, {
    name: "comments",
    schema: schema.extend({ comment_id: id("comment") }),
    primaryKey: { column: "comment_id", prefix: "comment" },
  })
  assert.equal(custom.table, "feedback__comments")
  assert.deepEqual(model.primaryKey, {
    column: "roadmap_item_id",
    prefix: "fbi",
  })
  assert.equal(
    model.schema.parse({ roadmap_item_id: key, title: "Example" })
      .roadmap_item_id,
    key
  )
  assert.equal(model.schema.safeParse({ title: "Example" }).success, false)
  assert.match(key, /^fbi_[A-Za-z0-9_-]{21}$/)
  assert.equal(id("other").safeParse(key).success, false)
  assert.equal(id().safeParse(createId()).success, true)
  assert.throws(
    () =>
      defineModel(module, {
        name: "items",
        schema,
        primaryKey: { column: "missing" },
      }),
    /Model schema is missing primary key column/
  )
  assert.throws(
    () =>
      defineModel(module, {
        schema: schema.extend({ roadmap_item_id: z.string() }),
      }),
    /already declares generated column roadmap_item_id/
  )
})

test("defineHandlers validates the module, operation names, and callable values", () => {
  assert.throws(() => defineHandlers({ ...feedback, id: "" }, {}), ZodError)
  assert.throws(() => defineHandlers(feedback, { unknown: () => [] }), ZodError)
  assert.throws(() => defineHandlers(feedback, { getTop: [] }), ZodError)
  assert.doesNotThrow(() => defineHandlers(feedback, {}))
})

test("defineConfig validates module definitions and rejects duplicate IDs", () => {
  assert.throws(() => defineConfig({ modules: [{ id: "broken" }] }), ZodError)
  assert.throws(
    () => defineConfig({ modules: [feedback, { ...feedback }] }),
    /Duplicate module ID: feedback/
  )
  assert.equal(defineConfig({ modules: [feedback] }).modules[0], feedback)
  assert.throws(
    () => defineConfig({ modules: [], framework: { create: "fastify" } }),
    ZodError
  )
  assert.throws(
    () => defineConfig({ modules: [], database: { filename: "db.sqlite" } }),
    ZodError
  )
})

test("createApp assembles each configured module with its own handlers", async () => {
  const other = defineModule({ ...feedback, id: "other" })
  const otherHandlers = defineHandlers(other, {
    getTop: () => [{ title: "Other feedback" }],
  })
  const config = defineConfig({ modules: [feedback, other] })
  const app = createApp(config, otherHandlers, handlers)

  assert.deepEqual(
    app.modules.map(({ id }) => id),
    ["feedback", "other"]
  )
  assert.deepEqual(await app.modules[1].invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "Other feedback" }],
  })
  assert.throws(() => createApp(config, handlers), /Missing handler for other/)
  assert.throws(
    () => createApp(defineConfig({ modules: [feedback] }), otherHandlers),
    /Module other is missing from the app config/
  )
})

test("start opens the configured database, sets up handlers, and mounts the framework once", async () => {
  const steps = []
  const app = createApp(
    defineConfig({
      modules: [feedback],
      database: {
        open() {
          steps.push("open")
          return {
            title: "Stored feedback",
            close: () => steps.push("close database"),
          }
        },
      },
      setup: ({ database }) => {
        steps.push("setup")
        return [
          defineHandlers(feedback, {
            getTop: () => [{ title: database.title }],
          }),
        ]
      },
      framework: {
        create: () => ({
          async mount(modules) {
            steps.push("mount")
            assert.deepEqual(await modules[0].invoke("getTop", {}), {
              kind: "success",
              data: [{ title: "Stored feedback" }],
            })
          },
          start() {
            steps.push("listen")
            return "http://localhost:3000"
          },
          close: () => steps.push("close framework"),
        }),
      },
    })
  )

  assert.throws(() => app.modules, /Start the app/)
  const start = app.start()
  assert.equal(app.start(), start)
  assert.equal(await start, "http://localhost:3000")
  assert.equal(app.modules[0].id, "feedback")
  await Promise.all([app.close(), app.close()])
  assert.deepEqual(steps, [
    "open",
    "setup",
    "mount",
    "listen",
    "close framework",
    "close database",
  ])
})

test("a mounting failure closes the framework and database without listening", async () => {
  const steps = []
  const app = createApp(
    defineConfig({
      modules: [],
      database: { open: () => ({ close: () => steps.push("close database") }) },
      framework: {
        create: () => ({
          mount() {
            throw new Error("route collision")
          },
          start() {
            assert.fail("Listening after a failed mount")
          },
          close: () => steps.push("close framework"),
        }),
      },
    })
  )

  await assert.rejects(app.start(), /route collision/)
  await app.close()
  assert.deepEqual(steps, ["close framework", "close database"])
})

test("a server module can supply its own database and handlers", async () => {
  let closed = false
  const serverModule = defineServerModule(feedback, {
    database: {
      open: () => ({
        title: "Module feedback",
        close: () => {
          closed = true
        },
      }),
    },
    setup: ({ database }) => [
      defineHandlers(feedback, { getTop: () => [{ title: database.title }] }),
    ],
  })
  const app = createApp(defineConfig({ modules: [serverModule] }))
  await app.start()
  assert.deepEqual(await app.modules[0].invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "Module feedback" }],
  })
  await app.close()
  assert.equal(closed, true)
  assert.throws(() => defineServerModule(feedback, { setup: null }), ZodError)
})

test("use caches services at their declared lifetimes and resolves service dependencies", async () => {
  let moduleSetups = 0
  let contextSetups = 0
  const shared = defineService(feedback, {
    lifetime: "module",
    setup: () => ({ generation: ++moduleSetups }),
  })
  const current = defineService(feedback, {
    setup: ({ use }) => ({ shared: use(shared), generation: ++contextSetups }),
  })
  const serviceRunner = createModuleRunner(
    feedback,
    defineHandlers(feedback, {
      getTop: ({ use }) => {
        const service = use(current)
        assert.equal(use(current), service)
        return [{ title: `${service.shared.generation}:${service.generation}` }]
      },
    })
  )

  assert.deepEqual(await serviceRunner.invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "1:1" }],
  })
  assert.deepEqual(await serviceRunner.invoke("getTop", {}), {
    kind: "success",
    data: [{ title: "1:2" }],
  })
})

test("use rejects cross-module, shorter-lived, and circular service dependencies", async () => {
  const other = defineModule({ ...feedback, id: "other" })
  const foreign = defineService(other, { setup: () => ({}) })
  const current = defineService(feedback, { setup: () => ({}) })
  const wrongLifetime = defineService(feedback, {
    lifetime: "module",
    setup: ({ use }) => use(current),
  })
  const cycle = defineService(feedback, { setup: ({ use }) => use(cycle) })

  for (const [service, expected] of [
    [foreign, /only use its own services/],
    [wrongLifetime, /cannot use a context service/],
    [cycle, /Circular service dependency/],
  ]) {
    const serviceRunner = createModuleRunner(
      feedback,
      defineHandlers(feedback, {
        getTop: ({ use }) => {
          use(service)
          return []
        },
      })
    )
    await assert.rejects(serviceRunner.invoke("getTop", {}), expected)
  }

  assert.throws(() => defineService(feedback, { setup: {} }), ZodError)
})
