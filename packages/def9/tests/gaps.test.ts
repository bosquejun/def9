import assert from "node:assert/strict"
import { test } from "node:test"

import {
  bind,
  combineContracts,
  defineConfig,
  defineContract,
  defineLogger,
  Def9Error,
  gap,
  isError,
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

test("a service calls the module's default until the app fills the gap", async () => {
  const unbound = appWith({
    defaults: { gaps: { notify: delivered("default") } },
  })
  await unbound.start()
  const send = unbound.api(notes).asSystem("test").send
  assert.deepEqual((await send({ to: "ada" })).data, { id: "default" })

  const calls: unknown[] = []
  const bound = appWith({
    defaults: { gaps: { notify: delivered("default") } },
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

test("a binding that throws or returns the wrong shape fails as GAP_FAILED", async () => {
  for (const implementation of [
    async () => {
      throw new Error("mail server down")
    },
    async () => ({ id: 42 }),
  ]) {
    // The second case breaks the output type on purpose, to test the runtime check.
    const app = appWith({ bindings: [bind(notify, implementation as never)] })
    await app.start()
    const { send } = app.api(notes).asSystem("test")
    await assert.rejects(send({ to: "ada" }), (failure: unknown) => {
      assert.ok(failure instanceof Def9Error)
      assert.ok(isError(failure, send, "GAP_FAILED"))
      assert.equal(failure.kind, "internal")
      // Tells a client which gap it was.
      const details: { gap: string } = failure.details
      assert.deepEqual(details, { gap: "notes.notify" })
      return true
    })
  }

  const runner = createModuleRunner(
    notes,
    notesHandlers({
      gaps: {
        notify: async () => {
          throw new Error("no default either")
        },
      },
    })
  )
  assert.deepEqual(await runner.invoke("send", { to: "ada" }), {
    kind: "gap_failed",
    gap: "notes.notify",
  })
})

test("bad input from the module fails as an internal error, not GAP_FAILED", async () => {
  const runner = createModuleRunner(
    notes,
    notesHandlers({ gaps: { notify: delivered("x") } })
  )
  await assert.rejects(runner.invoke("send", { to: "" }), ZodError)
})

test("startup stops when a gap has no binding and no default", async () => {
  await assert.rejects(
    async () => appWith().start(),
    /Gap notes\.notify has no binding and no default\. .*bind\(notes\.contract\.gaps\.notify, /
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
  // @ts-expect-error bind() takes a gap from a contract.
  assert.throws(() => bind({}, delivered("x")), ZodError)
})

test("only context services call gaps", async () => {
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
          // @ts-expect-error Handlers call services, never gaps.
          send: ({ use }) => use(notify)({ to: "ada" }),
          ping: () => ({ ok: true }),
        },
        { gaps: { notify: delivered("x") } }
      ),
      /Only services call gaps/,
    ],
    [
      defineHandlers(
        notes,
        {
          send: ({ use }) => use(fromModuleService).deliver({ to: "ada" }),
          ping: () => ({ ok: true }),
        },
        { gaps: { notify: delivered("x") } }
      ),
      /module service cannot call gap notes\.notify/,
    ],
  ] as const
  for (const [handlers, expected] of cases) {
    const runner = createModuleRunner(notes, handlers)
    await assert.rejects(runner.invoke("send", { to: "ada" }), expected)
  }
})

test("defaults must name declared gaps", () => {
  assert.throws(
    () =>
      defineHandlers(
        notes,
        { send: () => ({ id: "x" }), ping: () => ({ ok: true }) },
        // @ts-expect-error The contract declares no gap called other.
        { gaps: { other: delivered("x") } }
      ),
    /Expected a gap that notes's contract declares/
  )
})

test("combineContracts merges gaps and refuses two with one name", () => {
  const combined = combineContracts({
    contracts: {
      a: defineContract({
        gaps: { notify },
        operations: { getTop },
      }),
      b: defineContract({ gaps: { notify }, operations: {} }),
    },
  })
  assert.equal(combined.gaps.notify, notify)

  const other = gap({ input: z.object({}), output: z.void() })
  assert.throws(
    () =>
      combineContracts({
        contracts: {
          a: defineContract({
            gaps: { notify },
            operations: { getTop },
          }),
          b: defineContract({
            gaps: { notify: other },
            operations: {},
          }),
        },
      }),
    /define gap notify differently/
  )
  assert.throws(
    () =>
      defineContract({
        // @ts-expect-error A gap comes from gap().
        gaps: { notify: { input: z.object({}) } },
        operations: { top: query({ ...getTop }) },
      }),
    ZodError
  )
})
