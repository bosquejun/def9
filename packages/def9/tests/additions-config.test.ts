import assert from "node:assert/strict"
import { test } from "node:test"

import {
  before,
  defineConfig,
  defineContract,
  defineModule,
  query,
} from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineServerModule,
  findMissingHandlers,
} from "@def9/core/server"
import { z, ZodError } from "zod"

import { club, clubConfig, clubHandlers, limits } from "./support/club.ts"

const ping = query({
  auth: "public",
  input: z.object({}),
  output: z.object({}),
})
const none = defineContract({ operations: {} })
const plain = defineModule({
  id: "plain",
  contract: defineContract({ operations: { ping } }),
})
/** The same module from another copy of its package. */
const plainCopy = defineModule({
  id: "plain",
  contract: defineContract({ operations: { ping } }),
})

/** What a config that doesn't pass says, and where. */
function problems(run: () => unknown) {
  try {
    run()
  } catch (failure) {
    assert.ok(failure instanceof ZodError)
    return failure.issues.map(({ path, message }) => ({ path, message }))
  }
  return []
}

test("before() names an operation of an imported module", () => {
  const place = before(plain, "ping")
  assert.equal(place.module, plain)
  assert.equal(place.operation, "ping")
  assert.ok(Object.isFrozen(place))
  // @ts-expect-error Name the module itself, not the one the app installed.
  assert.throws(() => before(plain(), "ping"), /Expected a module from/)
  // @ts-expect-error The first argument is a module.
  assert.throws(() => before("plain", "ping"), ZodError)
  // Only the config knows whether the app wants this addition at all.
  // @ts-expect-error The module has no such operation.
  assert.doesNotThrow(() => before(plain, "pong"))
})

test("defineModule() refuses additions and needs that aren't a place or a module", () => {
  const define = (fields: object) => () =>
    defineModule({ id: "extra", contract: none, ...fields })
  assert.throws(define({ adds: { gate: "plain.ping" } }), /such as before\(/)
  assert.throws(
    define({ adds: { "gate-keeper": before(plain, "ping") } }),
    /Name additions in camelCase/
  )
  assert.throws(define({ needs: ["plain"] }), /Expected a module from/)
  assert.doesNotThrow(define({ needs: [plain] }))
})

test("the app must install every module that another one adds to or needs", () => {
  const gate = defineModule({
    id: "front-gate",
    contract: none,
    adds: { guard: before(plain, "ping") },
  })
  assert.deepEqual(
    problems(() => defineConfig({ modules: [gate()] })),
    [
      {
        path: ["modules", 0, "adds", "guard"],
        message:
          "Module front-gate adds guard to module plain, which isn't installed. Add plain to modules, or turn the addition off with { ...frontGate(), adds: { guard: false } }.",
      },
    ]
  )
  const caller = defineModule({ id: "caller", contract: none, needs: [plain] })
  assert.deepEqual(
    problems(() => defineConfig({ modules: [caller()] })),
    [
      {
        path: ["modules", 0, "module", "needs", 0],
        message:
          "Module caller needs module plain, which isn't installed. Add plain to modules.",
      },
    ]
  )
  // The order in the config doesn't matter.
  assert.deepEqual(
    problems(() => defineConfig({ modules: [gate(), caller(), plain()] })),
    []
  )
})

test("another copy of a module is told apart from a missing one", async () => {
  const gate = defineModule({
    id: "gate",
    contract: none,
    adds: { guard: before(plainCopy, "ping") },
    needs: [plainCopy],
  })
  assert.deepEqual(
    problems(() => defineConfig({ modules: [plain(), gate()] })).map(
      ({ message }) => message
    ),
    [
      "Module gate adds guard to another copy of module plain than the one installed. Keep one copy, such as by installing a single version of its package, or turn the addition off with { ...gate(), adds: { guard: false } }.",
      "Module gate needs another copy of module plain than the one installed. Keep one copy, such as by installing a single version of its package.",
    ]
  )

  const app = createApp(
    defineConfig({ modules: [plain()] }),
    defineHandlers(plain, { ping: () => ({}) })
  )
  await app.start()
  assert.throws(
    () => app.api(plainCopy).asSystem("test"),
    /The app has two copies of module plain/
  )
  assert.throws(
    // @ts-expect-error The app did not install this module.
    () => app.api(club).asSystem("test"),
    /Module club is missing from the app config/
  )
})

test("an addition before an operation that isn't there stops the app", () => {
  const gate = defineModule({
    id: "gate",
    contract: none,
    // As when a newer version of the module renamed its operation.
    // @ts-expect-error The module has no such operation.
    adds: { guard: before(plain, "pong") },
  })
  assert.deepEqual(
    problems(() => defineConfig({ modules: [plain(), gate()] })),
    [
      {
        path: ["modules", 1, "adds", "guard"],
        message:
          "Module gate adds guard before plain.pong, but module plain has no such operation. Install versions that fit together, or turn the addition off with { ...gate(), adds: { guard: false } }.",
      },
    ]
  )
})

test("an app turns an addition off by its name", () => {
  const gate = defineModule({
    id: "gate",
    contract: none,
    adds: { guard: before(plain, "ping"), lamp: before(club, "members") },
    needs: [plain],
  })
  // The club is only there for the lamp, so it may be missing.
  assert.doesNotThrow(() =>
    defineConfig({ modules: [plain(), { ...gate(), adds: { lamp: false } }] })
  )
  // Modules in `needs` are called by more than the additions.
  assert.match(
    problems(() =>
      defineConfig({
        modules: [{ ...gate(), adds: { guard: false, lamp: false } }],
      })
    )[0].message,
    /Module gate needs module plain/
  )
  assert.deepEqual(
    problems(() =>
      defineConfig({
        // @ts-expect-error The module adds nothing with this name.
        modules: [plain(), { ...plain(), adds: { lamps: false } }],
      })
    ).map(({ message }) => message),
    [
      "Module plain has no addition named lamps to turn off.",
      "Duplicate module ID: plain",
    ].sort()
  )
  assert.throws(
    () =>
      defineConfig({
        // @ts-expect-error An addition is on unless it is false.
        modules: [plain(), { ...gate(), adds: { lamp: true } }],
      }),
    ZodError
  )
})

test("defineHandlers() takes code for the additions a module declares", () => {
  assert.throws(
    () =>
      defineHandlers(
        limits,
        {},
        {
          // @ts-expect-error The module adds nothing with this name.
          adds: { size: () => {}, sizes: () => {} },
        }
      ),
    /Expected an addition that limits declares/
  )
  assert.throws(
    // @ts-expect-error The code is a function.
    () => defineHandlers(limits, {}, { adds: { size: "full" } }),
    /Expected a function that runs before the operation/
  )
  assert.throws(
    () =>
      defineHandlers(
        plain,
        { ping: () => ({}) },
        {
          // @ts-expect-error This module adds nothing.
          adds: { size: () => {} },
        }
      ),
    /Expected an addition that plain declares/
  )
})

test("an addition without code stops startup, and check names it", async () => {
  const bare = defineModule({
    id: "bare",
    contract: none,
    adds: { size: limits.adds.size },
    server: async (): Promise<unknown> => ({
      default: defineHandlers(bare, {}),
    }),
  })
  const app = createApp(clubConfig([bare()]), ...clubHandlers())
  await assert.rejects(app.start(), {
    message: "Missing handler for bare.adds.size",
  })

  const config = (off?: { size: false }) =>
    defineConfig({
      modules: [
        defineServerModule(club, {
          auth: { resolve: () => null, hasPermission: () => false },
          setup: async () => [],
        }),
        off ? { ...bare(), adds: off } : bare(),
      ],
    })
  assert.deepEqual(await findMissingHandlers(config()), ["bare.adds.size"])
  assert.deepEqual(await findMissingHandlers(config({ size: false })), [])

  // Code in a module's own server file is found like its handlers.
  const loaded = defineModule({
    id: "loaded",
    contract: none,
    adds: { size: limits.adds.size },
    server: async (): Promise<unknown> => ({
      default: defineHandlers(
        loaded,
        {},
        {
          adds: { size: ({ refuse }) => refuse("Loaded.") },
        }
      ),
    }),
  })
  const other = createApp(clubConfig([loaded()]), ...clubHandlers())
  await other.start()
  await assert.rejects(
    other.api(club).as({ id: "ada" }).join({ name: "Ada" }),
    { message: "Loaded." }
  )
  await other.close()
})

test("one addition can't have code in two handler groups", () => {
  const size = () => {}
  assert.throws(
    () =>
      createApp(
        clubConfig([limits()]),
        ...clubHandlers(),
        defineHandlers(limits, {}, { adds: { size } }),
        defineHandlers(limits, {}, { adds: { size } })
      ),
    /Duplicate handler for limits\.adds\.size/
  )
})
