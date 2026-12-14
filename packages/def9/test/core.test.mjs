import assert from "node:assert/strict"
import { test } from "node:test"

import {
  createId,
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  error,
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

test("validates paginated query definitions and supplies the standard input defaults", () => {
  const definition = {
    auth: "public",
    paginate: true,
    output: z.string().array(),
  }
  const operation = query(definition)
  assert.deepEqual(operation.input.parse({}), {
    pagination: { limit: 20, cursor: undefined },
  })
  assert.deepEqual(operation.input.parse({ limit: "100" }), {
    pagination: { limit: 100, cursor: undefined },
  })
  assert.throws(() => operation.input.parse({ limit: true }), ZodError)
  for (const field of ["limit", "cursor", "pagination"]) {
    assert.throws(
      () => query({ ...definition, input: z.object({ [field]: z.string() }) }),
      ZodError
    )
  }
  assert.throws(() => query({ ...definition, output: z.string() }), ZodError)
})

test("rejects undeclared permissions and requires a provider for protected operations", () => {
  const read = query({
    auth: { permission: "items.read" },
    input: z.object({}),
    output: z.string(),
  })
  const permissions = { items: { read: { description: "Read an item" } } }
  assert.throws(
    () => defineContract({ operations: { read } }),
    /Unknown module permission/
  )
  const module = defineModule({
    id: "record",
    contract: defineContract({ permissions, operations: { read } }),
  })
  assert.throws(
    () => defineConfig({ modules: [module] }),
    /requires an auth provider/
  )
  assert.throws(
    () =>
      createModuleRunner(
        module,
        defineHandlers(module, { read: () => "secret" })
      ),
    /requires an auth provider/
  )
})

test("validates operation error lists and reserves framework codes", () => {
  const definition = error({
    kind: "conflict",
    message: "The resource is locked",
  })
  assert.throws(() => error({ ...definition, kind: "unknown" }), ZodError)
  assert.throws(
    () => query({ ...getTop, errors: ["NOT_FOUND", "NOT_FOUND"] }),
    ZodError
  )
  assert.throws(
    () => defineContract({ errors: { NOT_FOUND: definition }, operations: {} }),
    /Reserved error code/
  )
  assert.throws(
    () =>
      defineContract({
        operations: { getTop: query({ ...getTop, errors: ["UNKNOWN"] }) },
      }),
    /Unknown operation error code/
  )
})

test("infer query output from the contract entity while preserving explicit outputs", () => {
  const entity = defineEntity({ schema: { title: z.string() } })
  const get = query({ auth: "public", input: z.object({}) })
  const list = query({ auth: "public", paginate: true })
  const projection = z.array(z.object({ title: z.string() }))
  const projected = query({
    auth: "public",
    paginate: true,
    output: projection,
  })
  const count = query({ auth: "public", input: z.object({}), output: z.int() })
  const contract = defineContract({
    entity,
    operations: { get, list, projected, count },
  })
  assert.equal(get.output, undefined)
  assert.equal(list.output, undefined)
  assert.equal(contract.operations.get.output, entity)
  assert.equal(contract.operations.list.output.element, entity)
  assert.equal(contract.operations.projected.output, projection)
  assert.equal(contract.operations.count.output, count.output)
  assert.throws(
    () => defineContract({ operations: { get } }),
    /A query without an output requires a contract entity/
  )
  assert.throws(
    () => mutation({ auth: "public", input: z.object({}) }),
    ZodError
  )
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
  assert.throws(() => query({ ...getTop, auth: "admin" }), ZodError)
  assert.throws(() => query({ ...getTop, output: "string" }), ZodError)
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
  const operations = { getTop }
  const api = { baseSegment: "auth" }
  assert.deepEqual(defineContract({ api, operations }).api, api)
  const identity = {
    singular: "response",
    plural: "responses",
  }
  assert.deepEqual(defineContract({ identity, operations }).identity, identity)
  assert.throws(
    () =>
      defineContract({
        identity: { ...identity, idPrefix: "res" },
        operations,
      }),
    ZodError
  )
  for (const baseSegment of ["", "Auth", "/auth", "auth/sign-in"]) {
    assert.throws(
      () => defineContract({ api: { baseSegment }, operations }),
      ZodError
    )
  }
  assert.throws(
    () => defineContract({ operations: { "a/b": getTop } }),
    ZodError
  )
  assert.throws(
    () =>
      defineContract({ operations: { getTop: { ...getTop, auth: "admin" } } }),
    ZodError
  )
})

test("defineModule validates its identifier and nested contract immediately", () => {
  assert.throws(() => defineModule({ ...feedback, id: ".." }), ZodError)
  assert.throws(() => defineModule({ ...feedback, contract: {} }), ZodError)
  const contract = defineContract({
    operations: { getTop: getTop },
  })
  assert.equal(defineModule({ ...feedback, contract }).id, "feedback")
  assert.throws(() => query({ ...getTop, collection: true }), ZodError)
  for (const path of [
    "items/top",
    "//items",
    "/Items",
    "/items/",
    "/:id",
    "/{slug}",
    "/foo?limit=2",
  ]) {
    assert.throws(() => query({ ...getTop, path }), ZodError)
    assert.throws(() => mutation({ ...getTop, path }), ZodError)
  }
})

test("identity is optional on the contract and rejected on the module", () => {
  assert.equal(feedback.contract.identity, undefined)
  const identity = {
    singular: "item",
    plural: "feedback-items",
  }
  assert.throws(() => defineModule({ ...feedback, identity }), ZodError)
  assert.throws(
    () =>
      defineContract({
        ...feedback.contract,
        identity: { ...identity, plural: "feedbackItems" },
      }),
    ZodError
  )
})

test("generated NanoIDs reserve underscores for positions after the first", () => {
  for (let index = 0; index < 1024; index++) {
    assert.match(createId(), /^[A-Za-z0-9-][A-Za-z0-9_-]{20}$/)
    assert.match(createId("fbi"), /^fbi_[A-Za-z0-9-][A-Za-z0-9_-]{20}$/)
  }
  assert.equal(
    id("fbi").parse("fbi__SdxodoDJn6zmj1xOuirx"),
    "fbi__SdxodoDJn6zmj1xOuirx"
  )
  assert.equal(
    id("fbi").parse("fbi_a_bcdefghijklmnopqrst"),
    "fbi_a_bcdefghijklmnopqrst"
  )
})

test("models use contract table names, a standard id column, and prefixed NanoIDs", () => {
  const module = defineModule({
    ...feedback,
    contract: defineContract({
      ...feedback.contract,
      identity: {
        singular: "roadmap-item",
        plural: "roadmap-items",
      },
    }),
  })
  const schema = z.object({ title: z.string() })
  const model = defineModel(module, { schema, idPrefix: "fbi" })

  const key = model.createId()
  assert.equal(model.module, module)
  assert.equal(model.name, "roadmap-items")
  assert.equal(model.table, "roadmap_items")
  const runner = createModuleRunner(
    module,
    defineHandlers(module, { getTop: () => [] })
  )
  assert.equal(runner.collectionName, "roadmap-items")
  assert.equal(runner.singularName, "roadmap-item")
  const defaultModel = defineModel(feedback, { schema })
  assert.equal(defaultModel.table, "feedbacks")
  assert.equal(defaultModel.primaryKey.column, "id")
  const custom = defineModel(feedback, {
    name: "comments",
    schema: schema.extend({ comment_id: id("comment") }),
    primaryKey: { column: "comment_id", prefix: "comment" },
  })
  assert.equal(custom.table, "feedback__comments")
  assert.deepEqual(Object.keys(custom.schema.shape), ["title", "comment_id"])
  assert.deepEqual(model.primaryKey, {
    column: "id",
    prefix: "fbi",
  })
  const row = {
    id: key,
    title: "Example",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  }
  assert.deepEqual(model.schema.parse(row), row)
  assert.equal(model.schema.safeParse({ ...row, id: undefined }).success, false)
  assert.equal(
    model.schema.safeParse({ ...row, createdAt: undefined }).success,
    false
  )
  assert.equal(
    model.schema.safeParse({ ...row, updatedAt: "yesterday" }).success,
    false
  )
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
  for (const name of ["id", "createdAt", "updatedAt"]) {
    assert.throws(
      () =>
        defineModel(module, { schema: schema.extend({ [name]: z.string() }) }),
      {
        message: `Model for feedback already declares generated column ${name}`,
      }
    )
  }
})

test("derives the storage model from the complete public entity", () => {
  const entity = defineEntity({
    schema: { title: z.string(), votes: z.int() },
    idPrefix: "fbi",
  })
  const module = defineModule({
    id: "feedback",
    contract: defineContract({ entity, operations: {} }),
  })
  const model = defineModel(module, { columns: { privateNote: z.string() } })
  const id = model.createId()
  assert.match(id, /^fbi_/)
  assert.equal(model.primaryKey.column, "id")
  assert.equal(model.schema.shape.id, entity.shape.id)

  const record = {
    title: "Dark mode",
    votes: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  }
  assert.deepEqual(entity.parse({ ...record, id, privateNote: "internal" }), {
    ...record,
    id,
  })
  assert.deepEqual(
    model.schema.parse({ ...record, id, privateNote: "internal" }),
    { ...record, id, privateNote: "internal" }
  )
  assert.throws(() =>
    defineModel(module, { columns: { updatedAt: z.string() } })
  )
  assert.throws(() => defineModel(module, { columns: { id: z.string() } }))
  assert.throws(
    () => defineModel(feedback),
    /requires an entity or an explicit schema/
  )
})

test("validates entity definitions and supports unprefixed IDs", () => {
  for (const name of ["id", "createdAt", "updatedAt"]) {
    assert.throws(
      () => defineEntity({ schema: { [name]: z.string() } }),
      ZodError
    )
  }
  assert.throws(() => defineEntity({ schema: { title: "string" } }), ZodError)
  assert.throws(() => defineEntity({ schema: {}, idPrefix: "fbi_" }), ZodError)
  const entity = defineEntity({ schema: {} })
  assert.throws(
    () => defineContract({ entity: z.object({}), operations: {} }),
    ZodError
  )
  const module = defineModule({
    id: "feedback",
    contract: defineContract({ entity, operations: {} }),
  })
  assert.equal(
    entity.shape.id.safeParse(defineModel(module).createId()).success,
    true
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
