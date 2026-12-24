import assert from "node:assert/strict"
import { test } from "node:test"

import { startBilling } from "./support/app.ts"

const month = (plan: string) => ({ plan, interval: "month" })

test("operators find customers and see what they are subscribed to", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const as = { as: app.adminCookie }
  const people = ["Ada", "Grace", "Linus", "Margaret"]
  const cookies = new Map<string, string>()
  for (const name of people) cookies.set(name, await app.signUp(name))
  const who = (name: string) => ({ as: cookies.get(name) })
  await app.subscribe(who("Ada"))
  await app.subscribe(who("Grace"), month("team"))
  const { id } = await app.subscribe(who("Linus"))
  store.end(id)
  await app.deliver()
  // Margaret opened the payment page and left.
  await app.checkout(who("Margaret"))

  type Row = {
    id: string
    name: string
    plan: { id: string } | null
    subscription: { status: string } | null
  }
  const list = async (query = "") => {
    const { body } = await app.call(`/billing/customers${query}`, as)
    return body.data as Row[]
  }
  const all = await list()
  assert.deepEqual(
    all
      .map(({ name, plan, subscription }) => [
        name,
        plan?.id,
        subscription?.status ?? null,
      ])
      .sort(),
    [
      ["Ada", "pro", "active"],
      ["Grace", "team", "active"],
      ["Linus", "free", "canceled"],
      ["Margaret", "free", null],
    ]
  )
  const names = async (query: string) =>
    (await list(query)).map(({ name }) => name).sort()
  assert.deepEqual(await names("?status=active"), ["Ada", "Grace"])
  assert.deepEqual(await names("?status=canceled"), ["Linus"])
  const grace = all.find(({ name }) => name === "Grace")
  assert.ok(grace)
  const detail = (await app.call(`/billing/customers/${grace.id}`, as)).body
    .data
  for (const search of [
    "Grace@Example.test",
    grace.id,
    detail.providerCustomerId,
  ]) {
    const query = `?search=${encodeURIComponent(search)}`
    assert.deepEqual(await names(query), ["Grace"], search)
  }
  assert.deepEqual(await names("?search=nobody"), [])
  assert.deepEqual(await names("?search=%25"), [])

  const first = await app.call("/billing/customers?limit=3", as)
  assert.equal(first.body.data.length, 3)
  const { nextCursor } = first.body.meta.pagination
  const rest = await list(`?limit=3&cursor=${nextCursor}`)
  assert.equal(rest.length, 1)
})

test("operators see a customer's whole history", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const as = { as: app.adminCookie }
  const ada = await app.signUp("Ada")
  const first = await app.subscribe({ as: ada })
  first.start_date -= 86_400 * 40
  store.end(first.id)
  await app.deliver()
  const second = await app.subscribe({ as: ada }, month("team"))
  const { customer } = await app.account({ as: ada })

  const { body } = await app.call(`/billing/customers/${customer.id}`, as)
  const { data } = body
  assert.equal(data.plan.id, "team")
  assert.deepEqual(data.limits, { projects: null })
  assert.equal(data.testMode, true)
  assert.equal(data.providerCustomerId, second.customer)
  assert.ok(data.syncedAt)
  type Past = { id: string; plan: { id: string }; status: string }
  assert.deepEqual(
    data.subscriptions.map(({ id, plan, status }: Past) => [
      id,
      plan.id,
      status,
    ]),
    [
      [second.id, "team", "active"],
      [first.id, "pro", "canceled"],
    ]
  )
  assert.equal(
    (await app.call("/billing/customers/usr_nobody", as)).status,
    404
  )
})

test("operators see what a customer still owes", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  const { customer } = await app.account({ as: ada })
  const owed = async () => {
    const path = `/billing/customers/${customer.id}`
    return (await app.call(path, { as: app.adminCookie })).body.data.payment
  }
  assert.equal(await owed(), null)

  const invoice = store.failPayment(id)
  await app.deliver()
  const payment = await owed()
  assert.equal(payment.invoiceId, invoice.id)
  assert.equal(payment.amountDue, invoice.total)
  assert.ok(payment.nextAttemptAt)
  assert.deepEqual(payment, (await app.account({ as: ada })).payment)

  store.retryPayment(invoice.id, true)
  await app.deliver()
  assert.equal(await owed(), null)
})

test("operators end, keep and refresh a subscription", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const as = { as: app.adminCookie }
  const ada = await app.signUp("Ada")
  const { id: subscription } = await app.subscribe({ as: ada })
  const { customer } = await app.account({ as: ada })
  const send = (action: string, body: object = {}, id = customer.id) =>
    app.post(`/billing/customers/${action}/${id}`, body, as)

  const ending = await send("cancel", { when: "period_end" })
  assert.deepEqual(ending.body.data, { id: customer.id, canceled: true })
  const account = await app.account({ as: ada })
  assert.equal(account.plan.id, "pro")
  assert.ok(account.subscription.endsAt)

  const resumed = await send("resume")
  assert.equal(resumed.body.data.subscription.endsAt, null)

  assert.equal((await send("cancel", { when: "now" })).status, 200)
  assert.equal((await app.account({ as: ada })).plan.id, "free")
  assert.equal(store.subscriptions.get(subscription)?.status, "canceled")
  assert.equal((await send("resume")).body.error.code, "NO_SUBSCRIPTION")
  // A listener may run again, or for someone who never paid.
  for (const who of [customer.id, "org_never-paid"]) {
    const again = await send("cancel", { when: "now" }, who)
    assert.deepEqual(again.body.data, { id: who, canceled: false })
  }
  assert.equal((await send("cancel")).status, 400)

  // Something changed in Stripe that the app has not heard of.
  const price = store.prices.get("price_team_month")
  assert.ok(price)
  const [{ id: inStripe }] = store.customers.values()
  store.subscribe({ customer: inStripe, price })
  app.lose()
  const refreshed = await send("refresh")
  assert.equal(refreshed.body.data.plan.id, "team")
  assert.equal((await send("refresh", {}, "usr_nobody")).status, 404)
})

test("the overview counts what subscriptions bring in a month", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const as = { as: app.adminCookie }
  const overview = async () =>
    (await app.call("/billing/overview", as)).body.data
  assert.deepEqual(await overview(), {
    canPay: true,
    testMode: true,
    revenue: [],
    subscriptions: {
      trialing: 0,
      active: 0,
      past_due: 0,
      unpaid: 0,
      paused: 0,
      incomplete: 0,
    },
    ending: 0,
    plans: [
      { plan: { id: "pro", name: "Pro" }, subscriptions: 0 },
      { plan: { id: "team", name: "Team" }, subscriptions: 0 },
    ],
    failedEvents: 0,
  })

  // 19.00 a month, 190.00 a year, and 49.00 that is late.
  await app.subscribe({ as: await app.signUp("Ada") })
  await app.subscribe(
    { as: await app.signUp("Grace") },
    { plan: "pro", interval: "year" }
  )
  const linus = await app.signUp("Linus")
  const late = await app.subscribe({ as: linus }, month("team"))
  store.failPayment(late.id)
  await app.post(
    "/billing/subscription/cancel",
    {},
    { as: await subscribed("Edsger") }
  )
  // Yen, a price no plan has, and a trial.
  const barbara = await app.signUp("Barbara")
  await app.checkout({ as: barbara })
  const customer = [...store.customers.values()].at(-1)?.id ?? ""
  store.subscribe({
    customer,
    price: store.addPrice({
      unit_amount: 3000,
      currency: "jpy",
      interval: "month",
    }),
    quantity: 2,
  })
  const pro = store.prices.get("price_pro_month")
  assert.ok(pro)
  const trial = store.addCustomer({})
  await app.checkout({ as: await app.signUp("Donald") })
  const donald = [...store.customers.values()].at(-1)?.id ?? trial.id
  store.subscribe({ customer: donald, price: pro, trialDays: 14 })
  await app.deliver()

  const now = await overview()
  assert.deepEqual(now.revenue, [
    { currency: "USD", monthly: 1900 * 2 + Math.round(19000 / 12) + 4900 },
    { currency: "JPY", monthly: 6000 },
  ])
  assert.deepEqual(now.subscriptions, {
    trialing: 1,
    active: 4,
    past_due: 1,
    unpaid: 0,
    paused: 0,
    incomplete: 0,
  })
  assert.equal(now.ending, 1)
  assert.deepEqual(now.plans, [
    { plan: { id: "pro", name: "Pro" }, subscriptions: 4 },
    { plan: { id: "team", name: "Team" }, subscriptions: 1 },
    { plan: null, subscriptions: 1 },
  ])

  async function subscribed(name: string) {
    const cookie = await app.signUp(name)
    await app.subscribe({ as: cookie })
    return cookie
  }
})

test("invoices are listed with who they are for, and link to Stripe", async (t) => {
  const app = await startBilling(t)
  const { store } = app.stripe
  const as = { as: app.adminCookie }
  const ada = await app.signUp("Ada")
  const grace = await app.signUp("Grace")
  const { id } = await app.subscribe({ as: ada })
  await app.subscribe({ as: grace })
  // A month apart, as they would be.
  const dated = (invoice: { created: number }, months: number) => {
    const at = invoice.created + months * 30 * 86_400
    Object.assign(invoice, { created: at })
    Object.assign(
      (invoice as unknown as { status_transitions: object }).status_transitions,
      { finalized_at: at }
    )
  }
  dated(store.renew(id), 1)
  dated(store.failPayment(id), 2)
  const draft = store.bill(store.subscriptions.get(id)!, { status: "draft" })
  await app.deliver()

  type Row = { id: string; status: string; customer: { name: string } }
  const list = async (path: string, who = as) =>
    (await app.call(path, who)).body.data as Row[]
  const mine = await list("/billing/invoices", { as: ada })
  assert.deepEqual(
    mine.map(({ status }) => status),
    ["open", "paid", "paid"]
  )
  assert.ok(!mine.some((invoice) => invoice.id === draft.id))
  const page = await app.call("/billing/invoices?limit=2", { as: ada })
  assert.equal(page.body.data.length, 2)
  assert.equal(page.body.meta.pagination.hasMore, true)

  const every = await list("/billing/customer-invoices")
  assert.equal(every.length, 4)
  assert.equal(every[0].customer.name, "Ada")
  assert.equal((await list("/billing/customer-invoices?status=open")).length, 1)
  const { customer } = await app.account({ as: grace })
  const theirs = await list(
    `/billing/customer-invoices?customerId=${customer.id}`
  )
  assert.deepEqual(
    theirs.map((invoice) => invoice.customer.name),
    ["Grace"]
  )
  assert.deepEqual(
    await list("/billing/customer-invoices?customerId=usr_nobody"),
    []
  )

  // The links expire, so they come from Stripe every time.
  const asked = app.stripe.requests.length
  const opened = await app.call(`/billing/invoices/${mine[0].id}`, { as: ada })
  assert.equal(opened.body.data.url, `${app.stripe.url}/invoice/${mine[0].id}`)
  assert.equal(app.stripe.requests.length, asked + 1)
  const operator = await app.call(
    `/billing/customer-invoices/${mine[0].id}`,
    as
  )
  assert.equal(operator.body.data.pdf, `${opened.body.data.url}/pdf`)
  for (const [path, who] of [
    [`/billing/invoices/${mine[0].id}`, { as: grace }],
    ["/billing/invoices/in_unknown", { as: ada }],
    ["/billing/customer-invoices/in_unknown", as],
  ] as const) {
    const answer = await app.call(path, who)
    assert.equal(answer.status, 404)
    assert.equal(answer.body.error.code, "INVOICE_NOT_FOUND")
  }
})
