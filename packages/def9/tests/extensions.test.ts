import assert from "node:assert/strict"
import { test } from "node:test"

import {
  bind,
  combineContracts,
  defineConfig,
  defineContract,
  defineLogger,
  Def9Error,
  extension,
  query,
} from "@def9/core"
import {
  createApp,
  createModuleRunner,
  defineHandlers,
  defineService,
} from "@def9/core/server"
import { z, ZodError } from "zod"

import { getTop } from "./support/feedback.ts"
import { feedback, notes, notesHandlers, notify } from "./support/notes.ts"

const delivered = (id: string) => async () => ({ id })

function appWith(
  options: {
    bindings?: Parameters<typeof defineConfig>[0]["bindings"]
    defaults?: Parameters<typeof notesHandlers>[0]
  } = {}
) {
  return createApp(
    defineConfig({
      modules: [notes],
      bindings: options.bindings,
      logger: defineLogger({ write() {} }),
    }),
    notesHandlers(options.defaults)
  )
}

function failsWithExtension(failure: unknown) {
  assert.ok(failure instanceof Def9Error)
  assert.equal(failure.code, "EXTENSION_FAILED")
  assert.equal(failure.kind, "internal")
  assert.deepEqual(failure.details, { extension: "notes.notify" })
  return true
}

test("a service calls the module's default until the app binds the extension point", async () => {
  const unbound = appWith({
    defaults: { extensions: { notify: delivered("default") } },
  })
  await unbound.start()
  const send = unbound.api(notes).asSystem("test").send
  assert.deepEqual((await send({ to: "ada" })).data, { id: "default" })

  const calls: unknown[] = []
  const bound = appWith({
    defaults: { extensions: { notify: delivered("default") } },
    bindings: [
      bind(notify, async (input, { api, logger }) => {
        calls.push(input)
        assert.equal(typeof logger.info, "function")
        // The binding calls installed modules as the operation's actor.
        const { data } = await api(notes).ping({})
        return { id: `bound:${input.to}:${data.ok}` }
      }),
    ],
  })
  await bound.start()
  const result = await bound.api(notes).asSystem("test").send({ to: "ada" })
  assert.deepEqual(result.data, { id: "bound:ada:true" })
  assert.deepEqual(calls, [{ to: "ada" }])
})

test("a binding that throws or returns the wrong shape fails as EXTENSION_FAILED", async () => {
  for (const implementation of [
    async () => {
      throw new Error("mail server down")
    },
    async () => ({ id: 42 }),
  ]) {
    // The second case breaks the output type on purpose, to test the runtime check.
    const app = appWith({ bindings: [bind(notify, implementation as never)] })
    await app.start()
    await assert.rejects(
      app.api(notes).asSystem("test").send({ to: "ada" }),
      failsWithExtension
    )
  }

  const runner = createModuleRunner(
    notes,
    notesHandlers({
      extensions: {
        notify: async () => {
          throw new Error("no default either")
        },
      },
    })
  )
  assert.deepEqual(await runner.invoke("send", { to: "ada" }), {
    kind: "extension_failed",
    extension: "notes.notify",
  })
})

test("bad input from the module fails as an internal error, not EXTENSION_FAILED", async () => {
  const runner = createModuleRunner(
    notes,
    notesHandlers({ extensions: { notify: delivered("x") } })
  )
  await assert.rejects(runner.invoke("send", { to: "" }), ZodError)
})

test("startup stops when an extension point has no binding and no default", async () => {
  await assert.rejects(
    async () => appWith().start(),
    /Extension point notes\.notify has no binding and no default/
  )
})

test("the config refuses bindings for missing modules and repeated bindings", () => {
  assert.throws(
    () =>
      defineConfig({
        modules: [feedback],
        bindings: [bind(notify, delivered("x"))],
      }),
    /isn't installed/
  )
  assert.throws(
    () =>
      defineConfig({
        modules: [notes],
        bindings: [bind(notify, delivered("a")), bind(notify, delivered("b"))],
      }),
    /notes\.notify has more than one binding/
  )
  // @ts-expect-error bind() takes an extension point from a contract.
  assert.throws(() => bind({}, delivered("x")), ZodError)
})

test("only context services call extension points", async () => {
  const fromModuleService = defineService(notes, {
    lifetime: "module",
    setup: ({
      use,
    }): { deliver: (input: { to: string }) => Promise<{ id: string }> } => ({
      // @ts-expect-error A module service has no caller to run the binding as.
      deliver: use(notify),
    }),
  })
  const cases = [
    [
      defineHandlers(
        notes,
        {
          // @ts-expect-error Handlers call services, never extension points.
          send: ({ use }) => use(notify)({ to: "ada" }),
          ping: () => ({ ok: true }),
        },
        { extensions: { notify: delivered("x") } }
      ),
      /Only services call extension points/,
    ],
    [
      defineHandlers(
        notes,
        {
          send: ({ use }) => use(fromModuleService).deliver({ to: "ada" }),
          ping: () => ({ ok: true }),
        },
        { extensions: { notify: delivered("x") } }
      ),
      /module service cannot call extension point notes\.notify/,
    ],
  ] as const
  for (const [handlers, expected] of cases) {
    const runner = createModuleRunner(notes, handlers)
    await assert.rejects(runner.invoke("send", { to: "ada" }), expected)
  }
})

test("defaults must name declared extension points", () => {
  assert.throws(
    () =>
      defineHandlers(
        notes,
        { send: () => ({ id: "x" }), ping: () => ({ ok: true }) },
        // @ts-expect-error The contract declares no extension point called other.
        { extensions: { other: delivered("x") } }
      ),
    /Expected an extension point that notes's contract declares/
  )
})

test("combineContracts merges extension points and refuses two with one name", () => {
  const combined = combineContracts({
    contracts: {
      a: defineContract({
        extensionPoints: { notify },
        operations: { getTop },
      }),
      b: defineContract({ extensionPoints: { notify }, operations: {} }),
    },
  })
  assert.equal(combined.extensionPoints.notify, notify)

  const other = extension({ input: z.object({}), output: z.void() })
  assert.throws(
    () =>
      combineContracts({
        contracts: {
          a: defineContract({
            extensionPoints: { notify },
            operations: { getTop },
          }),
          b: defineContract({
            extensionPoints: { notify: other },
            operations: {},
          }),
        },
      }),
    /define extension point notify differently/
  )
  assert.throws(
    () =>
      defineContract({
        // @ts-expect-error An extension point comes from extension().
        extensionPoints: { notify: { input: z.object({}) } },
        operations: { top: query({ ...getTop }) },
      }),
    ZodError
  )
})
