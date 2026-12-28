import assert from "node:assert/strict"
import { test } from "node:test"

import billing from "@def9/billing"
import { bind } from "@def9/core"

import { plans, startBilling } from "./support/app.ts"

const { resolveCustomer } = billing.contract.gaps

const month = (plan: string) => ({ plan, interval: "month" })

test("someone subscribes on Stripe's page and has the plan when they come back", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")

  const before = await app.account({ as: ada })
  assert.equal(before.plan.id, "free")
  assert.deepEqual(before.limits, { projects: 1 })
  assert.equal(before.subscription, null)
  assert.equal(before.canPay, true)
  assert.equal(before.testMode, true)
  assert.equal(before.customer.type, "user")

  const page = await app.checkout(
    { as: ada },
    { plan: "pro", interval: "month", returnTo: "/settings/billing?tab=plan" }
  )
  assert.equal(page.status, 200)
  assert.deepEqual(Object.keys(page.body.data), ["url"])
  const [session] = app.stripe.store.sessions.values()
  const { request } = session
  assert.equal(request.managed_payments, undefined)
  assert.deepEqual(request.line_items, {
    0: { price: "price_pro_month", quantity: "1" },
  })
  assert.equal(
    request.success_url,
    "https://app.example.test/settings/billing?tab=plan&billing=subscribed"
  )
  assert.equal(
    request.cancel_url,
    "https://app.example.test/settings/billing?tab=plan&billing=canceled"
  )
  const [customer] = app.stripe.store.customers.values()
  assert.equal(customer.email, "ada@example.test")
  assert.equal(customer.name, "Ada")
  assert.equal(customer.metadata.def9_customer, before.customer.id)

  // Nothing changes until they pay.
  assert.equal((await app.account({ as: ada })).plan.id, "free")
  app.stripe.store.pay(page.body.data.url)

  // The page they return to asks for the latest, so it needn't wait for events.
  const { body } = await app.post("/billing/account/refresh", {}, { as: ada })
  assert.equal(body.data.plan.id, "pro")
  assert.deepEqual(body.data.limits, { projects: 10 })
  assert.equal(body.data.subscription.status, "active")
  assert.equal(body.data.subscription.interval, "month")
  assert.equal(body.data.subscription.amount, 1900)
  assert.equal(body.data.subscription.currency, "USD")
  assert.equal(body.data.subscription.endsAt, null)
  assert.equal(body.data.subscription.cancelsAtOnce, false)
  assert.equal(body.data.payment, null)

  await app.deliver()
  assert.deepEqual(await app.account({ as: ada }), body.data)
})

test("an app can opt out of account-wide Managed Payments for checkout", async (t) => {
  const app = await startBilling(t, {
    stripeOptions: { managedPayments: false },
  })
  await app.checkout({ as: await app.signUp("Ada") })
  const [session] = app.stripe.store.sessions.values()
  assert.deepEqual(session.request.managed_payments, { enabled: "false" })
})

test("two clicks at once open one page, for one customer", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  const pages = await Promise.all(
    [1, 2, 3].map(() => app.checkout({ as: ada }))
  )
  const urls = new Set(pages.map(({ body }) => body.data.url))
  assert.equal(urls.size, 1)
  assert.equal(app.stripe.store.customers.size, 1)
  assert.equal(app.stripe.store.sessions.size, 1)
})

/** Something to wait for until a test opens it. */
function gate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

test("a click that finds the customer just made uses the same one", async (t) => {
  const second = gate()
  const paged = gate()
  let asked = 0
  const app = await startBilling(t, {
    bindings: [
      // Holds the second click here until the first one has its page.
      bind(resolveCustomer, async () => {
        if (++asked === 1) await second.opened
        else {
          second.open()
          await paged.opened
        }
        return { name: "Ada", email: "ada@example.test" }
      }),
    ],
  })
  const ada = await app.signUp("Ada")
  const clicks = [1, 2].map(() => app.checkout({ as: ada }))
  await Promise.race(clicks)
  paged.open()
  const [one, other] = await Promise.all(clicks)
  assert.equal(one?.body.data.url, other?.body.data.url)
  assert.equal(app.stripe.store.customers.size, 1)
  assert.equal(app.stripe.store.sessions.size, 1)
})

test("only one payment page is open at a time", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  const open = async (plan: string): Promise<string> =>
    (await app.checkout({ as: ada }, month(plan))).body.data.url

  const pro = await open("pro")
  assert.equal(await open("pro"), pro)
  const team = await open("team")
  assert.notEqual(team, pro)
  // Both could otherwise be paid.
  assert.throws(() => app.stripe.store.pay(pro), /payment page is expired/)
  // Choosing the first plan again opens a new page, not the closed one.
  const again = await open("pro")
  assert.notEqual(again, pro)
  app.stripe.store.pay(again)
})

test("nobody can subscribe twice, even before Stripe's events arrive", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  const page = await app.checkout({ as: ada })
  app.stripe.store.pay(page.body.data.url)
  const second = await app.checkout({ as: ada }, month("team"))
  assert.equal(second.status, 409)
  assert.equal(second.body.error.code, "ALREADY_SUBSCRIBED")
  assert.equal(app.stripe.store.sessions.size, 1)
})

test("a repeated request gets the same page without asking Stripe again", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  const request = {
    as: ada,
    headers: { "idempotency-key": "one-click-on-subscribe" },
  }
  const first = await app.checkout(request)
  const asked = app.stripe.requests.length
  const second = await app.checkout(request)
  assert.deepEqual(second.body.data, first.body.data)
  assert.equal(app.stripe.requests.length, asked)
})

test("people can only buy what the config sells", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  for (const body of [
    month("free"),
    month("enterprise"),
    { plan: "team", interval: "year" },
  ]) {
    const { status, body: answer } = await app.checkout({ as: ada }, body)
    assert.equal(status, 422, JSON.stringify(body))
    assert.equal(answer.error.code, "PLAN_NOT_AVAILABLE")
  }
  // The price is Stripe's, whatever the request says.
  for (const body of [
    { plan: "pro", interval: "week" },
    { interval: "month" },
    { plan: { id: "pro" }, interval: "month" },
  ]) {
    assert.equal((await app.checkout({ as: ada }, body)).status, 400)
  }
  const extra = { ...month("pro"), price: "price_mine", amount: 1 }
  await app.checkout({ as: ada }, extra)
  const [session] = app.stripe.store.sessions.values()
  assert.deepEqual(session.request.line_items, {
    0: { price: "price_pro_month", quantity: "1" },
  })
  assert.equal((await app.checkout({})).status, 401)
})

test("a trial is given once", async (t) => {
  const [free, pro, team] = plans
  const app = await startBilling(t, {
    options: { plans: [free, { ...pro, trialDays: 14 }, team] },
  })
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  assert.equal((await app.account({ as: ada })).trialAvailable, true)
  const subscription = await app.subscribe({ as: ada })
  const account = await app.account({ as: ada })
  assert.equal(account.trialAvailable, false)
  assert.equal(account.plan.id, "pro")
  assert.equal(account.subscription.status, "trialing")
  assert.equal(
    Date.parse(account.subscription.trialEndsAt) / 1000,
    subscription.trial_end
  )

  store.end(subscription.id)
  await app.deliver()
  const after = await app.account({ as: ada })
  assert.equal(after.plan.id, "free")
  assert.equal(after.trialAvailable, false)
  await app.checkout({ as: ada })
  const trials = [...store.sessions.values()].map(
    ({ request }) =>
      (request.subscription_data as { trial_period_days?: string })
        .trial_period_days
  )
  assert.deepEqual(trials, ["14", undefined])
})

test("the config decides what the payment page offers", async (t) => {
  const plain = await startBilling(t)
  await plain.checkout({ as: await plain.signUp("Ada") })
  const full = await startBilling(t, {
    options: { checkout: { promotionCodes: true } },
    stripeOptions: { automaticTax: true, taxIds: true },
  })
  await full.checkout({ as: await full.signUp("Ada") })
  const offers = [plain, full].map(({ stripe }) => {
    const [{ request }] = stripe.store.sessions.values()
    return {
      codes: request.allow_promotion_codes,
      tax: request.automatic_tax,
      ids: request.tax_id_collection,
      update: request.customer_update,
    }
  })
  assert.deepEqual(offers, [
    {
      codes: "false",
      tax: { enabled: "false" },
      ids: { enabled: "false" },
      update: undefined,
    },
    {
      codes: "true",
      tax: { enabled: "true" },
      ids: { enabled: "true" },
      update: { address: "auto", name: "auto" },
    },
  ])
})
