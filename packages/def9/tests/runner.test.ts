import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineModule,
  mutation,
  query,
} from "@def9/core"
import {
  createApp,
  createModuleRunner,
  defineHandlers,
  defineServerModule,
} from "@def9/core/server"
import { z, ZodError } from "zod"

import { feedback, handlers, runner } from "./support/feedback.ts"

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
      // @ts-expect-error The runtime must reject output that omits the declared title.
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

test("mutations validate definitions and share the operation runner", async () => {
  const inputSchema = z.object({ title: z.string().trim().min(1) })
  const output = z.object({ title: z.string() })
  const create = mutation({ auth: "public", input: inputSchema, output })
  const change = mutation({ ...create, method: "PATCH" })
  assert.equal(create.method, "POST")
  // @ts-expect-error A mutation cannot use GET.
  assert.throws(() => mutation({ ...create, method: "GET" }), ZodError)
  // @ts-expect-error The runtime must reject a non-Zod input schema.
  assert.throws(() => mutation({ ...create, input: {} }), ZodError)
  const module = defineModule({
    id: "feedback",
    contract: defineContract({ operations: { create, change } }),
  })
  let calls = 0
  const write = ({ input }: { input: z.output<typeof inputSchema> }) => {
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

test("defineHandlers validates the module, operation names, and callable values", () => {
  assert.throws(() => defineHandlers({ ...feedback, id: "" }, {}), ZodError)
  // @ts-expect-error The handler names must be declared operations.
  assert.throws(() => defineHandlers(feedback, { unknown: () => [] }), ZodError)
  // @ts-expect-error A handler must be callable.
  assert.throws(() => defineHandlers(feedback, { getTop: [] }), ZodError)
  assert.doesNotThrow(() => defineHandlers(feedback, {}))
})

test("an operation without auth rejects anonymous callers and serves identified ones", async () => {
  const module = defineModule({
    id: "report",
    contract: defineContract({
      operations: {
        whoami: query({
          input: z.object({}),
          output: z.object({ id: z.string() }),
        }),
      },
    }),
  })
  let calls = 0
  const app = createApp(
    defineConfig({
      modules: [
        defineServerModule(module, {
          auth: {
            resolve: ({ authorization }) =>
              authorization === "Bearer key" ? { id: "service" } : null,
            hasPermission: async () => false,
          },
        }),
      ],
    }),
    defineHandlers(module, {
      whoami: ({ authUser }) => {
        calls++
        return { id: authUser.id }
      },
    })
  )
  const [runner] = app.modules
  assert.deepEqual(await runner.invoke("whoami", {}), {
    kind: "unauthenticated",
  })
  assert.deepEqual(
    await runner.invoke(
      "whoami",
      {},
      { credentials: { authorization: "Bearer nope" } }
    ),
    { kind: "unauthenticated" }
  )
  assert.equal(calls, 0)
  assert.deepEqual(
    await runner.invoke(
      "whoami",
      {},
      { credentials: { authorization: "Bearer key" } }
    ),
    { kind: "success", data: { id: "service" } }
  )
  assert.deepEqual(
    await runner.invoke("whoami", {}, { authUser: { id: "person" } }),
    {
      kind: "success",
      data: { id: "person" },
    }
  )
})
