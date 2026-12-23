import assert from "node:assert/strict"
import { test } from "node:test"
import { setTimeout } from "node:timers/promises"

import { startStripe } from "@def9/test-support"

import { addPrices, startBilling, type BillingApp } from "./support/app.ts"

const password = "long enough password"

async function signIn(app: BillingApp, name: string) {
  const { cookie } = await app.post(
    "/auth/sign-in",
    { email: `${name.toLowerCase()}@example.test`, password },
    {}
  )
  assert.ok(cookie)
  return cookie
}

test("a slow answer from Stripe never replaces a newer one", async (t) => {
  const app = await startBilling(t)
  const { stripe, directory } = app
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  const other = await startBilling(t, { stripe, directory })
  const there = await signIn(other, "Ada")
  const refresh = (from: BillingApp, as: string) =>
    from.post("/billing/account/refresh", {}, { as })

  // One instance of the app has read the subscription when it ends, and the
  // other one hears of that and stores it first.
  let newer: Awaited<ReturnType<typeof refresh>> | undefined
  stripe.faults.before = async (_, path) => {
    if (path !== "/v1/invoices") return
    stripe.faults.before = undefined
    stripe.store.end(id)
    newer = await refresh(other, there)
  }
  const slower = await refresh(app, ada)
  assert.equal(newer?.body.data.plan.id, "free")
  assert.equal(slower.body.data.plan.id, "free")
  assert.equal((await other.account({ as: there })).plan.id, "free")
})

test("many syncs of one customer at once agree in the end", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  store.renew(id)
  const asked = app.stripe.requests.length
  // Holds the first answer long enough for the others to have asked too.
  app.stripe.faults.before = async () => {
    app.stripe.faults.before = undefined
    await setTimeout(1000)
  }
  const answers = await Promise.all(
    Array.from({ length: 5 }, () =>
      app.post("/billing/account/refresh", {}, { as: ada })
    )
  )
  assert.deepEqual(
    answers.map(({ status }) => status),
    [200, 200, 200, 200, 200]
  )
  // Whoever asks while one is running shares the next one.
  assert.equal(app.stripe.requests.length - asked, 6)
  const { body } = await app.call("/billing/invoices", { as: ada })
  assert.equal(body.data.length, 2)
})

test("a customer who is deleted in Stripe loses the plan and can start again", async (t) => {
  // Live too: deleting someone there is a decision, not a mistake with keys.
  for (const live of [false, true]) {
    const stripe = await startStripe({ live })
    t.after(() => stripe.close())
    addPrices(stripe)
    const app = await startBilling(t, { stripe })
    const ada = await app.signUp("Ada")
    const { customer } = await app.subscribe({ as: ada })
    stripe.store.deleteCustomer(customer)
    await app.deliver()
    const account = await app.account({ as: ada })
    assert.equal(account.plan.id, "free")
    assert.equal(account.subscription, null)
    assert.equal(account.ended.plan.id, "pro")

    await app.subscribe({ as: ada })
    assert.equal((await app.account({ as: ada })).plan.id, "pro")
    assert.equal(stripe.store.customers.size, 2)
  }
})

test("the key of another account never takes a plan from someone who pays", async (t) => {
  const stripe = await startStripe({ live: true })
  t.after(() => stripe.close())
  addPrices(stripe)
  const app = await startBilling(t, { stripe })
  const ada = await app.signUp("Ada")
  const { customer } = await app.subscribe({ as: ada })
  assert.equal((await app.account({ as: ada })).testMode, false)

  const known = stripe.store.customers.get(customer)
  assert.ok(known)
  stripe.store.customers.delete(customer)
  const refresh = () => app.post("/billing/account/refresh", {}, { as: ada })
  assert.equal((await refresh()).body.error.code, "STRIPE_UNAVAILABLE")
  assert.equal((await app.account({ as: ada })).plan.id, "pro")
  assert.ok(
    app.logs.some(
      ({ level, message }) =>
        level === "error" && /doesn't know a customer/.test(message)
    )
  )
  // The right key finds everything as it was.
  stripe.store.customers.set(customer, known)
  assert.equal((await refresh()).body.data.plan.id, "pro")
})

test("a test key never touches live customers, nor the other way round", async (t) => {
  const real = await startStripe({ live: true })
  t.after(() => real.close())
  addPrices(real)
  const app = await startBilling(t, { stripe: real })
  await app.subscribe({ as: await app.signUp("Ada") })

  const practice = await startStripe()
  t.after(() => practice.close())
  addPrices(practice)
  const trying = await startBilling(t, {
    stripe: practice,
    directory: app.directory,
  })
  const ada = await signIn(trying, "Ada")
  assert.equal((await trying.account({ as: ada })).plan.id, "free")
  await trying.subscribe({ as: ada }, { plan: "team", interval: "month" })
  assert.equal((await trying.account({ as: ada })).plan.id, "team")
  const list = async (from: BillingApp) =>
    (await from.call("/billing/customers", { as: from.adminCookie })).body.data
  assert.equal((await list(trying)).length, 1)

  const back = await startBilling(t, {
    stripe: real,
    directory: app.directory,
  })
  const account = await back.account({ as: await signIn(back, "Ada") })
  assert.equal(account.plan.id, "pro")
  assert.equal(account.testMode, false)
  assert.equal((await list(back))[0].plan.id, "pro")

  // While the key is missing, whoever pays keeps the plan.
  const keyless = await startBilling(t, {
    stripe: real,
    directory: app.directory,
    options: { stripe: { secretKey: undefined } },
  })
  const kept = await keyless.account({ as: await signIn(keyless, "Ada") })
  assert.equal(kept.plan.id, "pro")
  assert.equal(kept.canPay, false)
})

test("someone who signed up at an older price keeps the plan", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  await app.subscribe({ as: ada })
  // The price goes up: the lookup key moves to a new price of the product.
  const old = store.prices.get("price_pro_month")
  assert.ok(old)
  old.lookup_key = null
  old.active = false
  store.addPrice({
    id: "price_pro_month_2",
    product: "prod_pro",
    lookup_key: "pro_monthly",
    unit_amount: 2900,
  })
  await app.post("/billing/setup/refresh-plans", {}, { as: app.adminCookie })
  const account = await app.account({ as: ada })
  assert.equal(account.plan.id, "pro")
  assert.equal(account.subscription.amount, 1900)
  assert.deepEqual(account.plan.prices[0], {
    interval: "month",
    amount: 2900,
    currency: "USD",
  })
})

test("a price no plan has gives no plan, and operators can see who has it", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  await app.checkout({ as: ada })
  const [customer] = store.customers.values()
  store.subscribe({
    customer: customer.id,
    price: store.addPrice({ unit_amount: 500, interval: "week" }),
  })
  await app.deliver()
  const account = await app.account({ as: ada })
  assert.equal(account.plan.id, "free")
  assert.equal(account.subscription.status, "active")
  assert.equal(account.subscription.interval, null)
  const { body } = await app.call("/billing/customers", {
    as: app.adminCookie,
  })
  assert.equal(body.data[0].unknownPrice, true)
})

test("operators can list only those who pay a price no plan has", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const team = { plan: "team", interval: "month" }
  const names = async (query = "") => {
    const path = `/billing/customers?unknownPrice=true${query}`
    const { status, body } = await app.call(path, { as: app.adminCookie })
    assert.equal(status, 200)
    return body.data.map(({ name }: { name: string }) => name).sort()
  }
  await app.subscribe({ as: await app.signUp("Ada") })
  await app.subscribe({ as: await app.signUp("Grace") }, team)
  // Someone who only looked at the payment page has no price at all.
  await app.checkout({ as: await app.signUp("Margaret") })
  assert.deepEqual(await names(), [])

  /** Moves someone to a price of a product of its own, as in Stripe. */
  async function move(name: string) {
    const as = await app.signUp(name)
    const subscription = await app.subscribe({ as })
    const [item] = subscription.items.data
    item.price = store.addPrice({ unit_amount: 900, interval: "month" })
    store.emit("customer.subscription.updated", subscription)
    await app.deliver()
    return subscription
  }
  await move("Linus")
  const late = await move("Barbara")
  store.failPayment(late.id)
  const over = await move("Edsger")
  store.end(over.id)
  await app.deliver()
  assert.deepEqual(await names(), ["Barbara", "Linus"])
  assert.deepEqual(await names("&status=past_due"), ["Barbara"])
  assert.deepEqual(await names("&search=linus@example.test"), ["Linus"])
  assert.equal((await names("&limit=1")).length, 1)

  const wrong = await app.call("/billing/customers?unknownPrice=maybe", {
    as: app.adminCookie,
  })
  assert.equal(wrong.status, 400)
})
