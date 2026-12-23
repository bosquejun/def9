import assert from "node:assert/strict"
import { test } from "node:test"

import { signStripe } from "@def9/test-support"

import { startBilling, type BillingApp } from "./support/app.ts"

const hour = 3_600_000

/** The events the app stored, as operators see them. */
async function ledger(app: BillingApp, query = "") {
  const { body } = await app.call(`/billing/events${query}`, {
    as: app.adminCookie,
  })
  return body.data as {
    id: string
    type: string
    status: string
    source: string
    problem: string | null
  }[]
}

test("only what Stripe signed a moment ago is accepted", async (t) => {
  const app = await startBilling(t)
  const event = app.stripe.store.emit("invoice.paid", {
    object: "invoice",
    customer: "cus_1",
  })
  const { body, signature } = app.stripe.deliver(event)
  const now = Math.floor(Date.now() / 1000)
  const forged = [
    [body, undefined],
    [body, ""],
    [body, "t=1,v1=abc"],
    [body, signStripe(body, { secret: "whsec_" + "guess" })],
    [body, signStripe(body, { at: now - 600 })],
    // Signed for another body.
    [body.replace("cus_1", "cus_2"), signature],
    [`${body} `, signature],
  ] as const
  for (const [sent, signedWith] of forged) {
    const answer = await app.send(sent, signedWith)
    assert.equal(answer.status, 400, signedWith)
    assert.equal(answer.body.error.code, "INVALID_SIGNATURE")
  }
  assert.deepEqual(await ledger(app), [])

  assert.equal((await app.send(body, signature)).status, 200)
  assert.equal((await ledger(app)).length, 1)
})

test("a thin event is refused with the setting to change", async (t) => {
  const app = await startBilling(t)
  const thin = JSON.stringify({
    id: "evt_test_1",
    object: "v2.core.event",
    type: "v1.invoice.paid",
    livemode: false,
    related_object: { id: "in_1", type: "invoice", url: "/v1/invoices/in_1" },
  })
  const answer = await app.send(thin, signStripe(thin))
  assert.equal(answer.status, 400)
  assert.equal(answer.body.error.code, "EVENT_NOT_READABLE")
  assert.match(answer.body.error.message, /Snapshot as its payload format/)
  assert.ok(app.logs.some(({ message }) => /can't read an event/.test(message)))
  // Someone else only learns that the signature is wrong.
  const forged = await app.send(thin, signStripe(thin, { secret: "guess" }))
  assert.equal(forged.body.error.code, "INVALID_SIGNATURE")
  assert.deepEqual(await ledger(app), [])
})

test("an event from the other mode is refused", async (t) => {
  const app = await startBilling(t)
  const event = app.stripe.store.emit("invoice.paid", {
    object: "invoice",
    customer: "cus_1",
  })
  const answer = await app.sendEvent({ ...event, livemode: true })
  assert.equal(answer.status, 400)
  assert.equal(answer.body.error.code, "WRONG_MODE")
  assert.deepEqual(await ledger(app), [])
})

test("events nobody needs are let through and forgotten", async (t) => {
  const app = await startBilling(t)
  const { emit } = app.stripe.store
  const answers = [
    await app.sendEvent(emit("charge.succeeded", { customer: "cus_1" })),
    await app.sendEvent(emit("something.new", {})),
    // An invoice for nobody in particular.
    await app.sendEvent(emit("invoice.paid", { object: "invoice" })),
  ]
  assert.deepEqual(
    answers.map(({ status }) => status),
    [200, 200, 200]
  )
  assert.deepEqual(await ledger(app), [])
})

test("events for customers of another app are noted and left alone", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const stranger = store.addCustomer({ email: "someone@else.test" })
  const price = store.prices.get("price_pro_month")
  assert.ok(price)
  store.subscribe({ customer: stranger.id, price })
  const asked = app.stripe.requests.length
  await app.deliver()
  assert.equal(app.stripe.requests.length, asked)
  const events = await ledger(app)
  assert.ok(events.length > 0)
  assert.ok(events.every(({ status }) => status === "done"))
  const customers = await app.call("/billing/customers", {
    as: app.adminCookie,
  })
  assert.deepEqual(customers.body.data, [])
})

test("events may come twice and in any order", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  store.failPayment(id)
  const [invoice] = [...store.invoices.values()].slice(-1)
  store.retryPayment(invoice.id, true)
  const events = store.events.slice()
  app.lose()
  // The oldest news arrives last, and everything arrives again.
  for (const event of [...events].reverse().concat(events)) {
    assert.equal((await app.sendEvent(event)).status, 200)
    await app.app.jobs.run()
  }
  const account = await app.account({ as: ada })
  assert.equal(account.subscription.status, "active")
  assert.equal(account.payment, null)
  const stored = await ledger(app, "?limit=100")
  assert.equal(new Set(stored.map((event) => event.id)).size, stored.length)
  assert.ok(stored.every(({ status }) => status === "done"))
})

test("a burst of events reads the customer once", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  store.renew(id)
  store.renew(id)
  const asked = app.stripe.requests.length
  const events = await app.deliver()
  assert.ok(events.length >= 4)
  // The customer, its subscriptions and its invoices.
  assert.equal(app.stripe.requests.length - asked, 3)
})

test("an event that can't be handled is tried again, and says so meanwhile", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  store.end(id)
  app.stripe.faults.failures = 1000
  await app.deliver()
  const failed = await ledger(app, "?status=failed")
  assert.equal(failed.length, 1)
  assert.equal(failed[0].problem, "Stripe didn't answer as expected.")
  assert.equal((await app.account({ as: ada })).plan.id, "pro")
  const overview = await app.call("/billing/overview", { as: app.adminCookie })
  assert.equal(overview.body.data.failedEvents, 1)

  app.stripe.faults.failures = 0
  const retry = (event: string) =>
    app.post(`/billing/events/retry/${event}`, {}, { as: app.adminCookie })
  assert.equal((await retry("evt_unknown")).status, 404)
  assert.equal((await retry(failed[0].id)).status, 200)
  await app.app.jobs.run()
  assert.deepEqual(await ledger(app, "?status=failed"), [])
  assert.equal((await app.account({ as: ada })).plan.id, "free")
})

test("the hourly check finds what never arrived", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  const next = (hours: number) => {
    const at = new Date(Date.now() + hours * hour)
    at.setUTCMinutes(17, 30, 0)
    return at
  }
  await app.app.jobs.run({ now: next(1) })

  store.end(id)
  app.lose()
  // The check leaves the last minutes alone, since events may be on their way.
  for (const event of store.events) event.created -= 600
  await app.app.jobs.run({ now: next(2) })
  await app.app.jobs.run({ now: next(2) })
  assert.equal((await app.account({ as: ada })).plan.id, "free")
  const missed = (await ledger(app)).filter(
    ({ source }) => source !== "webhook"
  )
  assert.deepEqual(
    missed.map(({ type, status }) => [type, status]),
    [["customer.subscription.deleted", "done"]]
  )
  assert.ok(
    app.logs.some(({ message }) => /never reached the app/.test(message))
  )
  const setup = await app.call("/billing/setup", { as: app.adminCookie })
  assert.ok(setup.body.data.webhook.lastMissedAt)
  assert.ok(setup.body.data.webhook.lastReceivedAt)
})
