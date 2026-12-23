import assert from "node:assert/strict"
import { test } from "node:test"

import { startStripe, StripeRefusal } from "@def9/test-support"

import { appUrl, plans, startBilling, type BillingApp } from "./support/app.ts"

const setupOf = async (app: BillingApp) =>
  (await app.call("/billing/setup", { as: app.adminCookie })).body.data

test("anyone can see the plans, with prices from Stripe", async (t) => {
  const app = await startBilling(t)
  const { status, body } = await app.call("/billing/plans")
  assert.equal(status, 200)
  assert.deepEqual(body.data, [
    {
      id: "free",
      name: "Free",
      description: null,
      features: [],
      limits: { projects: 1 },
      prices: [],
      free: true,
      trialDays: null,
    },
    {
      id: "pro",
      name: "Pro",
      description: "For one busy team",
      features: ["10 projects"],
      limits: { projects: 10 },
      prices: [
        { interval: "month", amount: 1900, currency: "USD" },
        { interval: "year", amount: 19000, currency: "USD" },
      ],
      free: false,
      trialDays: null,
    },
    {
      id: "team",
      name: "Team",
      description: null,
      features: [],
      limits: { projects: null },
      prices: [{ interval: "month", amount: 4900, currency: "USD" }],
      free: false,
      trialDays: null,
    },
  ])
  // Stripe is asked once, not for every visitor.
  const asked = app.stripe.requests.length
  await Promise.all([1, 2, 3].map(() => app.call("/billing/plans")))
  assert.equal(app.stripe.requests.length, asked)
})

test("the first visitors share one question to Stripe", async (t) => {
  const app = await startBilling(t)
  await Promise.all([1, 2, 3, 4].map(() => app.call("/billing/plans")))
  assert.equal(app.stripe.requests.length, 1)
})

test("a price that can't be sold is left out, and operators see why", async (t) => {
  const stripe = await startStripe()
  t.after(() => stripe.close())
  const { addPrice } = stripe.store
  const good = { unit_amount: 1000, interval: "month" }
  addPrice({ ...good, lookup_key: "good", product: "prod_good" })
  addPrice({ ...good, lookup_key: "archived", active: false })
  addPrice({ ...good, lookup_key: "weekly", interval: "week" })
  addPrice({ ...good, lookup_key: "quarterly", interval_count: 3 })
  addPrice({ ...good, lookup_key: "metered", usage_type: "metered" })
  addPrice({ ...good, lookup_key: "tiered", billing_scheme: "tiered" })
  addPrice({ ...good, lookup_key: "shared", product: "prod_good" })
  const names = [
    "good",
    "archived",
    "weekly",
    "quarterly",
    "metered",
    "tiered",
    "shared",
    "nowhere",
  ]
  const app = await startBilling(t, {
    stripe,
    options: {
      plans: names.map((name) => ({
        id: name,
        name,
        prices: { month: name },
      })),
    },
  })
  const { plans: configured, pricesReadAt } = await setupOf(app)
  type Configured = { id: string; prices: { problem: string | null }[] }
  assert.deepEqual(
    Object.fromEntries(
      configured.map(({ id, prices }: Configured) => [id, prices[0].problem])
    ),
    {
      // Neither can be told apart from the other after a switch.
      good: "shared_product",
      shared: "shared_product",
      archived: "inactive",
      weekly: "wrong_interval",
      quarterly: "wrong_interval",
      metered: "not_fixed",
      tiered: "not_fixed",
      nowhere: "missing",
    }
  )
  assert.ok(pricesReadAt)
  const { body } = await app.call("/billing/plans")
  assert.ok(body.data.every(({ prices }: { prices: [] }) => !prices.length))
  const answer = await app.checkout(
    { as: await app.signUp("Ada") },
    { plan: "archived", interval: "month" }
  )
  assert.equal(answer.body.error.code, "PLAN_NOT_AVAILABLE")
  assert.ok(app.logs.some(({ message }) => /can't be sold/.test(message)))
})

test("a changed price shows once Stripe says so, or when an operator asks", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const month = async () =>
    (await app.call("/billing/plans")).body.data[1].prices[0]?.amount
  assert.equal(await month(), 1900)
  const price = store.prices.get("price_pro_month")
  assert.ok(price)
  price.lookup_key = null
  store.addPrice({
    product: "prod_pro",
    lookup_key: "pro_monthly",
    unit_amount: 2100,
  })
  assert.equal(await month(), 1900)
  store.emit("price.updated", price)
  await app.deliver()
  assert.equal(await month(), 2100)

  const newest = [...store.prices.values()].at(-1)
  assert.ok(newest)
  newest.unit_amount = 2200
  const refresh = (as?: string) =>
    app.post("/billing/setup/refresh-plans", {}, { as })
  assert.equal((await refresh(await app.signUp("Ada"))).status, 403)
  assert.equal((await refresh(app.adminCookie)).status, 200)
  assert.equal(await month(), 2200)
})

test("a price can be named by its ID", async (t) => {
  const [free, , team] = plans
  const app = await startBilling(t, {
    options: {
      plans: [free, { ...team, prices: { month: "price_team_month" } }],
    },
  })
  const { body } = await app.call("/billing/plans")
  assert.equal(body.data[1].prices[0].amount, 4900)
})

test("the log names the permission that a restricted key lacks", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  app.stripe.faults.before = (_method, path) => {
    if (path !== "/v1/checkout/sessions") return
    throw new StripeRefusal(403, {
      type: "invalid_request_error",
      message:
        "The provided key 'rk_test_*****abcd' does not have the required permissions for this endpoint on account 'acct_1'. Having the 'rak_checkout_session_write' permission would allow this request to continue.",
    })
  }
  const pro = { plan: "pro", interval: "month" }
  const answer = await app.post("/billing/checkout", pro, { as: ada })
  assert.equal(answer.body.error.code, "PROVIDER_UNAVAILABLE")
  const logs = JSON.stringify(app.logs)
  assert.match(logs, /"permission":"rak_checkout_session_write"/)
  assert.doesNotMatch(logs, /rk_test_|acct_1/)
})

test("the setup page says what is missing, without showing secrets", async (t) => {
  const app = await startBilling(t)
  /** What pages with amounts need to know, without a question to Stripe. */
  async function modeOf(some: BillingApp) {
    const asked = app.stripe.requests.length
    const { body } = await some.call("/billing/mode", { as: some.adminCookie })
    assert.equal(app.stripe.requests.length, asked)
    return body.data
  }
  const provider = { id: "stripe", name: "Stripe" }
  assert.deepEqual(await modeOf(app), {
    canPay: true,
    testMode: true,
    provider,
  })
  const working = await setupOf(app)
  assert.equal(working.key, "working")
  assert.equal(working.testMode, true)
  assert.equal(working.appUrl, appUrl)
  assert.deepEqual(working.webhook, {
    secret: true,
    lastReceivedAt: null,
    lastMissedAt: null,
  })
  assert.doesNotMatch(JSON.stringify(working), /standin/)

  const wrong = await startBilling(t, {
    stripe: app.stripe,
    stripeOptions: { secretKey: ["sk", "test", "other"].join("_") },
  })
  assert.equal((await setupOf(wrong)).key, "refused")
  // Stripe's refusal names the key, so it must stay out of the log.
  assert.doesNotMatch(JSON.stringify(wrong.logs), /sk_test_|Invalid API Key/)

  const missing = await startBilling(t, {
    stripe: app.stripe,
    stripeOptions: { secretKey: undefined, webhookSecret: undefined },
  })
  const nothing = await setupOf(missing)
  assert.equal(nothing.key, "missing")
  assert.equal(nothing.webhook.secret, false)
  assert.equal(nothing.testMode, false)
  assert.deepEqual(await modeOf(missing), {
    canPay: false,
    testMode: false,
    provider,
  })
  assert.ok(
    nothing.plans.every(({ prices }: { prices: { problem: null }[] }) =>
      prices.every(({ problem }) => problem === null)
    )
  )
})
