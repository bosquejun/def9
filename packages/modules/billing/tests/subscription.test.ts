import assert from "node:assert/strict"
import { test } from "node:test"

import type { FakeStripe } from "@def9/test-support"

import { appUrl, plans, startBilling } from "./support/app.ts"

type Portal = Record<string, Record<string, unknown>>
const lastPortal = (stripe: FakeStripe) =>
  [...stripe.store.portals.values()].at(-1)?.request as Portal

test("people switch plans on Stripe's page, which shows the difference first", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const subscription = await app.subscribe({ as: ada })
  const change = (plan: string, interval: string, as = ada) =>
    app.post(
      "/billing/subscription/change",
      { plan, interval, returnTo: "/billing" },
      { as }
    )

  const page = await change("team", "month")
  assert.equal(page.status, 200)
  assert.deepEqual(lastPortal(app.stripe).flow_data, {
    type: "subscription_update_confirm",
    subscription_update_confirm: {
      subscription: subscription.id,
      items: {
        0: {
          id: subscription.items.data[0].id,
          price: "price_team_month",
          quantity: "1",
        },
      },
    },
    after_completion: {
      type: "redirect",
      redirect: { return_url: `${appUrl}/billing?billing=changed` },
    },
  })
  const [portal] = store.configurations.values()
  const { subscription_update } = portal.features as Portal
  assert.deepEqual(subscription_update, {
    enabled: "true",
    default_allowed_updates: { 0: "price" },
    products: {
      0: {
        product: "prod_pro",
        prices: { 0: "price_pro_month", 1: "price_pro_year" },
      },
      1: { product: "prod_team", prices: { 0: "price_team_month" } },
    },
    proration_behavior: "always_invoice",
    trial_update_behavior: "continue_trial",
  })
  // Nothing changes until they confirm.
  assert.equal((await app.account({ as: ada })).plan.id, "pro")
  store.confirmSwitch(page.body.data.url)
  await app.deliver()
  const account = await app.account({ as: ada })
  assert.equal(account.plan.id, "team")
  assert.deepEqual(account.limits, { projects: null })
  assert.equal(account.subscription.amount, 4900)

  const answers = [
    await change("team", "month"),
    await change("free", "month"),
    await change("team", "year"),
    await change("pro", "month", await app.signUp("Grace")),
  ]
  assert.deepEqual(
    answers.map(({ status, body }) => [status, body.error.code]),
    [
      [409, "ALREADY_ON_PLAN"],
      [422, "PLAN_NOT_AVAILABLE"],
      [422, "PLAN_NOT_AVAILABLE"],
      [409, "NO_SUBSCRIPTION"],
    ]
  )
  // The same plan by the year is another price.
  assert.equal((await change("pro", "year")).status, 200)
})

test("canceling keeps the plan until the period ends, and can be undone", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  const send = (path: string) =>
    app.post(`/billing/subscription/${path}`, {}, { as: ada })

  const canceled = await send("cancel")
  assert.equal(canceled.status, 200)
  const { plan, subscription } = canceled.body.data
  assert.equal(plan.id, "pro")
  assert.equal(subscription.status, "active")
  assert.equal(subscription.endsAt, subscription.periodEndsAt)
  assert.equal(canceled.body.data.ended, null)
  assert.equal(store.subscriptions.get(id)?.cancel_at_period_end, true)
  // Doing it again changes nothing.
  assert.deepEqual((await send("cancel")).body.data, canceled.body.data)
  // Stripe refuses a switch now, so it isn't offered.
  const change = await app.post(
    "/billing/subscription/change",
    { plan: "team", interval: "month" },
    { as: ada }
  )
  assert.equal(change.body.error.code, "CHANGE_NOT_POSSIBLE")

  const resumed = await send("resume")
  assert.equal(resumed.body.data.subscription.endsAt, null)
  assert.equal(store.subscriptions.get(id)?.cancel_at_period_end, false)
  assert.equal((await send("resume")).status, 200)

  await send("cancel")
  const { ended_at: endedAt } = store.end(id)
  await app.deliver()
  const after = await app.account({ as: ada })
  assert.equal(after.plan.id, "free")
  assert.equal(after.subscription, null)
  assert.deepEqual(after.ended, {
    plan: { id: "pro", name: "Pro" },
    endedAt: new Date((endedAt ?? 0) * 1000).toISOString(),
  })
  for (const path of ["cancel", "resume"]) {
    const { status, body } = await send(path)
    assert.equal(status, 409)
    assert.equal(body.error.code, "NO_SUBSCRIPTION")
  }
})

test("a date that was set in Stripe can be undone too", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  const stored = app.stripe.store.subscriptions.get(id)
  assert.ok(stored)
  stored.cancel_at = stored.created + 86_400
  const cancel = () => app.post("/billing/subscription/cancel", {}, { as: ada })
  // It ends before its period does, so canceling must not make it longer.
  const { data } = (await cancel()).body
  assert.equal(Date.parse(data.subscription.endsAt) / 1000, stored.cancel_at)
  assert.equal(stored.cancel_at_period_end, false)
  await app.post("/billing/subscription/resume", {}, { as: ada })
  assert.equal(stored.cancel_at, null)
})

test("a failed payment leaves time to fix it before the plan is lost", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  const invoice = store.failPayment(id)
  await app.deliver()
  const late = await app.account({ as: ada })
  assert.equal(late.plan.id, "pro")
  assert.equal(late.subscription.status, "past_due")
  assert.equal(late.subscription.cancelsAtOnce, true)
  assert.deepEqual(late.payment, {
    invoiceId: invoice.id,
    amountDue: 1900,
    currency: "USD",
    nextAttemptAt: new Date(
      (invoice.next_payment_attempt ?? 0) * 1000
    ).toISOString(),
  })

  store.giveUp(id, "unpaid")
  await app.deliver()
  const unpaid = await app.account({ as: ada })
  assert.equal(unpaid.plan.id, "free")
  assert.deepEqual(unpaid.limits, { projects: 1 })
  assert.equal(unpaid.subscription.status, "unpaid")
  // What they would have again once they pay.
  assert.deepEqual(unpaid.subscription.plan, { id: "pro", name: "Pro" })
  assert.equal(unpaid.payment.invoiceId, invoice.id)

  store.retryPayment(invoice.id, true)
  await app.deliver()
  const paid = await app.account({ as: ada })
  assert.equal(paid.plan.id, "pro")
  assert.equal(paid.payment, null)
})

test("canceling what isn't paid for ends it at once, so nobody is charged later", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const first = await app.subscribe({ as: ada })
  store.failPayment(first.id)
  await app.deliver()
  const { body } = await app.post(
    "/billing/subscription/cancel",
    {},
    { as: ada }
  )
  assert.equal(body.data.plan.id, "free")
  assert.equal(body.data.subscription, null)
  assert.equal(store.subscriptions.get(first.id)?.status, "canceled")
})

test("a first payment that never came leaves nothing that ended", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  const stored = store.subscriptions.get(id)
  assert.ok(stored)
  stored.status = "incomplete"
  store.emit("customer.subscription.updated", stored)
  await app.deliver()
  const waiting = await app.account({ as: ada })
  assert.equal(waiting.plan.id, "free")
  assert.equal(waiting.subscription.status, "incomplete")

  // Stripe gives up on it after a day.
  Object.assign(stored, {
    status: "incomplete_expired",
    ended_at: stored.created + 86_400,
  })
  store.emit("customer.subscription.updated", stored)
  await app.deliver()
  const account = await app.account({ as: ada })
  assert.equal(account.subscription, null)
  assert.equal(account.ended, null)
  const { body } = await app.call(`/billing/customers/${account.customer.id}`, {
    as: app.adminCookie,
  })
  const [past] = body.data.subscriptions
  assert.equal(past.status, "canceled")
  assert.equal(past.endedAt, null)
})

test("canceling ends every subscription, in case there are two", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const first = await app.subscribe({ as: ada })
  // Such as one that someone added in Stripe's dashboard.
  const price = store.prices.get("price_team_month")
  assert.ok(price)
  const second = store.subscribe({ customer: first.customer, price })
  await app.post("/billing/subscription/cancel", {}, { as: ada })
  for (const { id } of [first, second]) {
    assert.equal(store.subscriptions.get(id)?.cancel_at_period_end, true)
  }
})

test("the payment method and billing details change on Stripe's page", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  const open = (body: object) =>
    app.post("/billing/portal", { returnTo: "/billing", ...body }, { as: ada })
  assert.equal((await open({})).body.error.code, "NO_SUBSCRIPTION")
  await app.subscribe({ as: ada })

  const done = `${appUrl}/billing?billing=updated`
  assert.equal((await open({})).status, 200)
  assert.equal(lastPortal(app.stripe).return_url, done)
  assert.equal(lastPortal(app.stripe).flow_data, undefined)
  await open({ page: "payment_method" })
  assert.deepEqual(lastPortal(app.stripe).flow_data, {
    type: "payment_method_update",
    after_completion: { type: "redirect", redirect: { return_url: done } },
  })
  assert.equal((await open({ page: "other" })).status, 400)
  assert.equal((await open({ returnTo: "https://evil.example" })).status, 400)
})

test("the portal's settings follow the plans, without piling up in Stripe", async (t) => {
  const app = await startBilling(t)
  const { stripe, directory } = app
  const ada = await app.signUp("Ada")
  await app.subscribe({ as: ada })
  const open = (from: typeof app, as: string) =>
    from.post("/billing/portal", {}, { as })
  await open(app, ada)
  await open(app, ada)
  assert.equal(stripe.store.configurations.size, 1)

  const [free, pro] = plans
  const next = await startBilling(t, {
    stripe,
    directory,
    options: { plans: [free, pro] },
  })
  const signedIn = await next.post(
    "/auth/sign-in",
    { email: "ada@example.test", password: "long enough password" },
    {}
  )
  assert.equal((await open(next, signedIn.cookie!)).status, 200)
  assert.equal(stripe.store.configurations.size, 1)
  const [settings] = stripe.store.configurations.values()
  const { subscription_update } = settings.features as Portal
  assert.deepEqual(Object.keys(subscription_update.products as object), ["0"])

  // Another Stripe account doesn't have them, so they are made again.
  stripe.store.configurations.clear()
  assert.equal((await open(next, signedIn.cookie!)).status, 200)
  assert.equal(stripe.store.configurations.size, 1)
})
