import assert from "node:assert/strict"
import { test } from "node:test"

import { Def9Error } from "@def9/core"
import { defineService } from "@def9/core/server"
import { ZodError } from "zod"

import { feedback } from "./support/feedback.ts"
import { createLedgerApp, ledger, shop } from "./support/ledger.ts"

const person = { id: "person" }

function failsWith(code: string, details?: unknown) {
  return (failure: unknown) => {
    assert.ok(failure instanceof Def9Error)
    assert.equal(failure.code, code)
    if (details !== undefined) assert.deepEqual(failure.details, details)
    return true
  }
}

test("app.api() calls run as the named user and return typed data", async () => {
  const { app } = createLedgerApp(["person"])
  const api = app.api(ledger).as(person)

  const whoami = await api.whoami()
  const id: string = whoami.data.id
  assert.equal(id, "person")
  assert.deepEqual(whoami, {
    data: { id: "person", actor: "user" },
    meta: null,
  })
  // The output schema drops fields the contract does not declare.
  assert.deepEqual((await api.add({ amount: "5" })).data, { amount: 5 })

  const { data, meta } = await api.entries({ limit: 1 })
  assert.deepEqual(data, [{ id: "a" }])
  assert.equal(meta.pagination.hasMore, true)
  const next: string | null = meta.pagination.nextCursor
  assert.ok(next)
})

test("app.api() requires an installed module, an actor, and declared operations", async () => {
  const { app } = createLedgerApp()
  // @ts-expect-error Calls outside a request must name an actor first.
  assert.equal(app.api(ledger).whoami, undefined)
  // @ts-expect-error The contract does not declare this operation.
  assert.equal(app.api(ledger).as(person).missing, undefined)
  assert.throws(
    // @ts-expect-error The app did not install this module.
    () => app.api(feedback).as(person),
    /Module feedback is missing from the app config/
  )
  // @ts-expect-error The operation requires an input.
  await assert.rejects(app.api(ledger).as(person).add(), Def9Error)
})

test("in-process calls enforce input validation and permissions", async () => {
  const api = createLedgerApp().app.api(ledger).as(person)
  await assert.rejects(api.add({ amount: 1 }), failsWith("FORBIDDEN"))
  // A caller without permission learns nothing about the input.
  await assert.rejects(api.add({ amount: -1 }), failsWith("FORBIDDEN"))
  const writer = createLedgerApp(["person"]).app.api(ledger).as(person)
  await assert.rejects(writer.add({ amount: -1 }), (failure: unknown) => {
    assert.ok(failsWith("VALIDATION_FAILED")(failure))
    const { details } = failure as { details: { issues: { path: unknown }[] } }
    assert.deepEqual(details.issues[0].path, ["amount"])
    return true
  })
  await assert.rejects(
    writer.add({ amount: 13 }),
    failsWith("LOCKED", { by: "auditor" })
  )
})

test("the system actor needs a reason and gets no permission bypass", async () => {
  const { app, logs } = createLedgerApp()
  const system = app.api(ledger).asSystem("seed")
  assert.deepEqual((await system.whoami()).data, {
    id: "system",
    actor: "system: seed",
  })
  const entry = logs.find(({ message }) => message === "whoami")
  assert.equal(entry?.fields.actor, "system")
  assert.equal(entry?.fields.reason, "seed")
  await assert.rejects(system.add({ amount: 1 }), failsWith("FORBIDDEN"))
  const granted = createLedgerApp(["system"]).app.api(ledger).asSystem("seed")
  assert.deepEqual((await granted.add({ amount: 1 })).data, { amount: 1 })

  assert.throws(() => app.api(ledger).asSystem("  "), ZodError)
  // Neither trusted code nor an auth provider can pass a user off as the system.
  assert.throws(() => app.api(ledger).as({ id: "system" }), ZodError)
  await assert.rejects(
    app.modules[0].invoke(
      "whoami",
      {},
      { credentials: { authorization: "system" } }
    ),
    ZodError
  )
})

test("nested calls keep the actor, request ID, and permission checks", async () => {
  const { app, logs } = createLedgerApp(["writer"])
  const [, runner] = app.modules
  assert.deepEqual(
    await runner.invoke(
      "whoami",
      {},
      { authUser: person },
      { requestId: "req_1" }
    ),
    { kind: "success", data: { id: "person", actor: "user" } }
  )
  const entry = logs.find(({ message }) => message === "whoami")
  assert.equal(entry?.fields.requestId, "req_1")
  assert.equal(entry?.fields.moduleId, "ledger")
  assert.deepEqual((await app.api(shop).asSystem("audit").whoami()).data, {
    id: "system",
    actor: "system: audit",
  })

  const asWriter = app.api(shop).as({ id: "writer" })
  assert.deepEqual((await asWriter.sell({ amount: 2 })).data, { amount: 2 })
  // The service maps the ledger's FORBIDDEN to an error its operation declares.
  await assert.rejects(
    app.api(shop).as(person).sell({ amount: 2 }),
    failsWith("SALE_REFUSED")
  )
  // An anonymous caller stays anonymous, and an unhandled nested failure is
  // not exposed as the outer operation's own error.
  await assert.rejects(
    runner.invoke("whoami", {}),
    failsWith("UNAUTHENTICATED")
  )
})

test("a nested call's session change reaches the outer invocation", async () => {
  const { app } = createLedgerApp()
  assert.deepEqual(await app.modules[1].invoke("open", {}), {
    kind: "success",
    data: { success: true },
    session: { token: "t".repeat(43), expiresAt: "2099-01-01T00:00:00.000Z" },
  })
})

test("module services have no current actor, so they receive no api", () => {
  defineService(shop, {
    lifetime: "module",
    // @ts-expect-error Only services created per operation can call other modules.
    setup: ({ api }) => ({ api }),
  })
})
