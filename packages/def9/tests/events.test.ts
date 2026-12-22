import assert from "node:assert/strict"
import { test } from "node:test"

import {
  combineContracts,
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  event,
  mutation,
  on,
} from "@def9/core"
import type { LogRecord } from "@def9/core/adapters"
import {
  createModuleRunner,
  defineHandlers,
  defineService,
} from "@def9/core/server"
import { z, ZodError } from "zod"

import { getTop } from "./support/feedback.ts"
import {
  accountHandlers,
  accounts,
  greetings,
  startAccounts,
  welcome,
} from "./support/events.ts"

const { signedUp, closed } = accounts.contract.events

test("each listener gets the event in the background, as the system", async () => {
  greetings.length = 0
  const seen: unknown[] = []
  const app = await startAccounts([
    on(signedUp, {
      name: "greetNewUser",
      run: async ({ userId }, { api, event, attempt }) => {
        seen.push({ ...event, attempt })
        await api(welcome).greet({ userId })
      },
    }),
    on(signedUp, {
      name: "countSignUps",
      run: async ({ userId }) => {
        seen.push(userId)
      },
    }),
  ])
  const { data } = await app
    .api(accounts)
    .asSystem("test")
    .signUp({ userId: "ada" })
  assert.match(data.eventId, /^evt_/)
  // Listeners run later, not during the operation.
  assert.deepEqual(greetings, [])

  assert.equal(await app.jobs.run(), 2)
  assert.deepEqual(greetings, [
    { userId: "ada", actor: "listener:greetNewUser" },
  ])
  const [delivery] = seen.filter((entry) => typeof entry === "object") as {
    id: string
    name: string
    emittedAt: Date
    attempt: number
  }[]
  assert.equal(delivery.id, data.eventId)
  assert.equal(delivery.name, "accounts.signedUp")
  assert.ok(delivery.emittedAt instanceof Date)
  assert.equal(delivery.attempt, 1)
  assert.ok(seen.includes("ada"))
  assert.equal(await app.jobs.run(), 0)
  await app.close()
})

test("a failing listener never fails the operation, and is retried, then logged", async () => {
  const records: LogRecord[] = []
  const tries: number[] = []
  const app = await startAccounts(
    [
      on(signedUp, {
        name: "flaky",
        attempts: 2,
        backoffMs: 0,
        run: async (_, { attempt }) => {
          tries.push(attempt)
          throw new Error("welcome service down")
        },
      }),
    ],
    defineLogger({ write: (record) => records.push(record) })
  )
  await app.api(accounts).asSystem("test").signUp({ userId: "ada" })
  assert.equal(await app.jobs.run(), 2)
  assert.deepEqual(tries, [1, 2])
  assert.ok(
    records.some(
      ({ level, message }) =>
        level === "error" &&
        message === "Job listener:flaky failed for good after 2 tries"
    )
  )
  await app.close()
})

test("an event nobody listens to queues nothing", async () => {
  const app = await startAccounts([
    on(closed, { name: "archive", run: async () => {} }),
  ])
  const { data } = await app
    .api(accounts)
    .asSystem("test")
    .signUp({ userId: "ada" })
  assert.match(data.eventId, /^evt_/)
  assert.equal(await app.jobs.run(), 0)
  await app.close()

  // Outside an app there are no listeners, so emitting only checks the payload.
  const runner = createModuleRunner(accounts, accountHandlers)
  const result = await runner.invoke("signUp", { userId: "ada" })
  assert.equal(result.kind, "success")
})

test("emitting checks the payload, that it survives JSON, and that the event is the module's own", async () => {
  const dated = event({ payload: z.object({ at: z.date() }) })
  const module = defineModule({
    id: "dates",
    contract: defineContract({
      events: { dated },
      operations: {
        emit: mutation({
          auth: "public",
          input: z.object({ kind: z.string() }),
          output: z.object({ ok: z.boolean() }),
        }),
      },
    }),
  })
  const emitter = defineService(module, {
    setup: ({ events }) => ({
      async emit(kind: string) {
        if (kind === "invalid") {
          // @ts-expect-error The payload needs a date.
          await events.emit(dated, { at: "never" })
        }
        if (kind === "date") await events.emit(dated, { at: new Date() })
        if (kind === "foreign") {
          // @ts-expect-error A module emits only its own events.
          await events.emit(signedUp, {
            userId: "x",
            at: new Date().toISOString(),
          })
        }
        return { ok: true }
      },
    }),
  })
  const runner = createModuleRunner(
    module,
    defineHandlers(module, {
      emit: ({ input, use }) => use(emitter).emit(input.kind),
    })
  )
  await assert.rejects(runner.invoke("emit", { kind: "invalid" }), ZodError)
  await assert.rejects(
    runner.invoke("emit", { kind: "date" }),
    /doesn't survive JSON/
  )
  await assert.rejects(
    runner.invoke("emit", { kind: "foreign" }),
    /can only emit events its own contract declares/
  )
})

test("the config refuses listeners for missing modules and repeated names", () => {
  const noop = async () => {}
  assert.throws(
    () =>
      defineConfig({
        modules: [welcome],
        listeners: [on(signedUp, { name: "greet", run: noop })],
      }),
    /reacts to an event of a module that isn't installed/
  )
  assert.throws(
    () =>
      defineConfig({
        modules: [accounts],
        listeners: [
          on(signedUp, { name: "greet", run: noop }),
          on(closed, { name: "greet", run: noop }),
        ],
      }),
    /Two listeners are named greet/
  )
  assert.throws(() => on(signedUp, { name: "Greet-User", run: noop }), ZodError)
  // @ts-expect-error on() takes an event.
  assert.throws(() => on({}, { name: "greet", run: noop }), /takes an event/)
})

test("contracts take events from event(), and combineContracts merges them", () => {
  assert.throws(
    () =>
      defineContract({
        // @ts-expect-error An event comes from event().
        events: { signedUp: { payload: z.object({}) } },
        operations: { getTop },
      }),
    ZodError
  )
  const combined = combineContracts({
    contracts: {
      a: defineContract({ events: { signedUp }, operations: { getTop } }),
      b: defineContract({ events: { signedUp, closed }, operations: {} }),
    },
  })
  assert.equal(combined.events.signedUp, signedUp)
  assert.equal(combined.events.closed, closed)
  assert.throws(
    () =>
      combineContracts({
        contracts: {
          a: defineContract({ events: { signedUp }, operations: { getTop } }),
          b: defineContract({ events: { signedUp: closed }, operations: {} }),
        },
      }),
    /define event signedUp differently/
  )
})
