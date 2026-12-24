// What someone could gain by cheating at payments: another person's plan or
// invoices, a plan nobody paid for, or a real payment page that leads astray.
import assert from "node:assert/strict"
import { test } from "node:test"

import { signStripe } from "@def9/test-support"
import { z } from "zod"

import { startServer, type Server } from "./support/app.ts"
import { startOrganization } from "./support/organization.ts"
import { appUrl, prices } from "./support/payments.ts"

const base = "/api/v1/billing"
const month = (plan: string) => ({ plan, interval: "month" })
const seconds = () => Math.floor(Date.now() / 1000)

const rows = z.array(z.looseObject({ id: z.string() }))
const pageSchema = z.object({ url: z.string() })
const accountSchema = z.looseObject({
  plan: z.object({ id: z.string() }),
  subscription: z.looseObject({ status: z.string() }).nullable(),
})

type Headers = Record<string, string>

async function accountOf(server: Server, headers: Headers) {
  const { data } = await server.must("GET", `${base}/account`, { headers })
  return accountSchema.parse(data)
}

async function invoicesOf(server: Server, headers: Headers) {
  const { data } = await server.must("GET", `${base}/invoices`, { headers })
  return rows.parse(data)
}

test("nobody sees or changes what someone else pays for", async (t) => {
  const server = await startServer(t)
  const { stripe } = server
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  // Both pay for something, so Eve gets as far as anyone could.
  await server.subscribe(eve.session)
  const subscription = await server.subscribe(ada.session)
  const [invoice] = await invoicesOf(server, ada.session)
  const before = await accountOf(server, ada.session)
  assert.equal(before.plan.id, "pro")

  // The answer for a real invoice must match the one for an unknown ID.
  const attack = { headers: eve.session }
  const [real, unknown] = await Promise.all(
    [invoice.id, "in_unknown"].map((id) =>
      server.call("GET", `${base}/invoices/${id}`, attack)
    )
  )
  assert.equal(real.status, 404)
  assert.deepEqual([real.code, real.message], [unknown.code, unknown.message])

  // Naming Ada in every way she could be named never reaches her.
  const names = {
    id: ada.id,
    customerId: ada.id,
    ownerId: ada.id,
    userId: ada.id,
    customer: subscription.customer,
    subscription: subscription.id,
  }
  const asked = stripe.requests.length
  const query = new URLSearchParams(names).toString()
  for (const path of ["account", "invoices"]) {
    const { text } = await server.call(
      "GET",
      `${base}/${path}?${query}`,
      attack
    )
    for (const secret of [ada.id, subscription.id, invoice.id]) {
      assert.ok(!text.includes(secret), text)
    }
  }
  for (const [path, input] of [
    ["account/refresh", {}],
    ["subscription/change", month("team")],
    ["subscription/cancel", {}],
    ["subscription/resume", {}],
    ["portal", {}],
  ] as const) {
    const body = { ...input, ...names }
    const { text } = await server.call("POST", `${base}/${path}`, {
      ...attack,
      body,
    })
    assert.ok(!text.includes(ada.id), text)
  }
  // Stripe was only asked about Eve, and never about Ada.
  const requests = stripe.requests.slice(asked).map(({ path }) => path)
  const pages = [...stripe.store.portals.values()].map((page) => page.request)
  assert.ok(requests.length > 0 && pages.length > 0)
  for (const secret of [subscription.customer, subscription.id, invoice.id]) {
    assert.ok(!JSON.stringify([requests, pages]).includes(secret))
  }
  await server.deliver()
  assert.deepEqual(await accountOf(server, ada.session), before)
})

test("a payment page is never shared with whoever sends the same key", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  const open = async (session: Headers) => {
    const { data } = await server.must("POST", `${base}/checkout`, {
      headers: { ...session, "idempotency-key": "the-same-for-both" },
      body: month("pro"),
    })
    return pageSchema.parse(data).url
  }
  const own = await open(ada.session)
  assert.equal(await open(ada.session), own)
  assert.notEqual(await open(eve.session), own)
})

test("what is paid comes from the config, whatever the request says", async (t) => {
  const server = await startServer(t)
  const { stripe } = server
  const { session: headers } = await server.signUp("eve")
  const cheap = stripe.store.addPrice({ unit_amount: 1, interval: "month" })
  await server.call("POST", `${base}/checkout`, {
    headers,
    body: {
      ...month("pro"),
      price: cheap.id,
      priceId: cheap.id,
      amount: 1,
      currency: "jpy",
      quantity: 0,
      trialDays: 365,
      discounts: [{ coupon: "everything-free" }],
    },
  })
  await server.must("POST", `${base}/checkout`, { headers, body: month("pro") })
  for (const { request } of stripe.store.sessions.values()) {
    assert.deepEqual(request.line_items, {
      0: { price: prices.pro.id, quantity: "1" },
    })
    assert.equal(request.discounts, undefined)
    assert.doesNotMatch(JSON.stringify(request), /trial/)
  }

  const opened = stripe.store.sessions.size
  for (const plan of [
    "free",
    "enterprise",
    cheap.id,
    prices.pro.id,
    prices.pro.lookup_key,
    "__proto__",
    "constructor",
  ]) {
    const { status } = await server.call("POST", `${base}/checkout`, {
      headers,
      body: month(plan),
    })
    assert.ok([400, 422].includes(status), `${plan} got ${status}`)
  }
  assert.equal(stripe.store.sessions.size, opened)
})

test("only Stripe can say what happened, and only its own records count", async (t) => {
  const server = await startServer(t)
  const { store } = server.stripe
  const { session: headers } = await server.signUp("eve")
  // She opened the payment page, and never paid.
  await server.must("POST", `${base}/checkout`, { headers, body: month("pro") })
  const [customer] = store.customers.values()
  const claim = (values: object = {}) =>
    JSON.stringify({
      id: "evt_forged",
      object: "event",
      type: "customer.subscription.created",
      created: seconds(),
      livemode: false,
      data: {
        object: {
          id: "sub_forged",
          object: "subscription",
          customer: customer.id,
          status: "active",
          items: { data: [{ price: { ...prices.pro, active: true } }] },
        },
      },
      ...values,
    })
  const send = (raw: string, signature?: string) =>
    server.call("POST", `${base}/webhooks/payments`, {
      raw,
      headers: signature === undefined ? {} : { "stripe-signature": signature },
    })

  const forged = claim()
  const [stamp, code] = signStripe(forged).split(",")
  const live = claim({ livemode: true })
  const attempts: Record<string, [string, string?]> = {
    "no signature": [forged],
    "an empty signature": [forged, ""],
    "only a time": [forged, stamp],
    "only a code": [forged, code],
    "another secret": [forged, signStripe(forged, { secret: "guess" })],
    "an empty secret": [forged, signStripe(forged, { secret: "" })],
    "a code for another time": [forged, `t=${seconds() + 1},${code}`],
    "an old signature": [forged, signStripe(forged, { at: seconds() - 3600 })],
    "a changed body": [claim({ id: "evt_other" }), signStripe(forged)],
    "one more space": [`${forged} `, signStripe(forged)],
    "a scheme of old": [forged, signStripe(forged).replace("v1=", "v0=")],
    "the other mode": [live, signStripe(live)],
  }
  for (const [name, [body, signature]] of Object.entries(attempts)) {
    const response = await send(body, signature)
    assert.equal(response.status, 400, name)
    assert.match(response.code ?? "", /^(INVALID_SIGNATURE|WRONG_MODE)$/, name)
  }
  const { data } = await server.must("GET", `${base}/events`, {
    headers: server.admin.session,
  })
  assert.deepEqual(data, [])

  // A signed event only says where to look, and Stripe has no such subscription.
  assert.equal((await send(forged, signStripe(forged))).status, 200)
  await server.deliver()
  const account = await accountOf(server, headers)
  assert.equal(account.plan.id, "free")
  assert.equal(account.subscription, null)
})

test("nobody is sent to another site after a real payment page", async (t) => {
  const server = await startServer(t)
  const { store } = server.stripe
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  await server.subscribe(ada.session)
  const opened = () => store.sessions.size + store.portals.size
  const before = opened()
  for (const returnTo of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    " //evil.example",
    `${appUrl}.evil.example`,
    `${appUrl}@evil.example`,
    appUrl.replace("https:", "http:"),
    `${appUrl}:8443`,
    "javascript:alert(document.cookie)",
    "data:text/html,<script>alert(1)</script>",
  ]) {
    for (const [headers, path, input] of [
      [eve.session, "checkout", month("pro")],
      [ada.session, "subscription/change", month("team")],
      [ada.session, "portal", {}],
    ] as const) {
      const { status, code } = await server.call("POST", `${base}/${path}`, {
        headers,
        body: { ...input, returnTo },
      })
      assert.deepEqual(
        [status, code],
        [400, "RETURN_NOT_ALLOWED"],
        `${path} to ${returnTo}`
      )
    }
  }
  assert.equal(opened(), before)
})

test("Stripe's keys, and links that open someone's billing, are never kept", async (t) => {
  const server = await startServer(t)
  const { stripe } = server
  const ada = await server.signUp("ada")
  await server.subscribe(ada.session)
  const [invoice] = await invoicesOf(server, ada.session)
  const asAda = { headers: ada.session }
  const asAdmin = { headers: server.admin.session }
  const links = [
    await server.must("POST", `${base}/portal`, { ...asAda, body: {} }),
    await server.must("GET", `${base}/invoices/${invoice.id}`, asAda),
  ].map(({ data }) => pageSchema.parse(data).url)

  const responses = [
    await server.must("GET", `${base}/plans`),
    await server.must("GET", `${base}/account`, asAda),
    await server.must("GET", `${base}/setup`, asAdmin),
    await server.must("GET", `${base}/overview`, asAdmin),
    await server.must("GET", `${base}/events`, asAdmin),
    await server.must("GET", `${base}/customers/${ada.id}`, asAdmin),
  ]
  // Stripe's own refusals are where a key would slip into a message.
  stripe.faults.failures = 10
  responses.push(
    await server.call("POST", `${base}/portal`, { ...asAda, body: {} }),
    await server.call("POST", `${base}/customers/refresh/${ada.id}`, {
      ...asAdmin,
      body: {},
    })
  )
  assert.deepEqual(
    responses.slice(-2).map(({ code }) => code),
    ["PROVIDER_UNAVAILABLE", "PROVIDER_UNAVAILABLE"]
  )

  const secrets = [stripe.key, "whsec_"]
  for (const { text } of responses) {
    for (const secret of secrets) assert.ok(!text.includes(secret), text)
  }
  const places = {
    log: server.logs.join("\n"),
    database: await server.storedText(),
  }
  assert.ok(places.database.includes(invoice.id), "Read the wrong files")
  for (const [place, text] of Object.entries(places)) {
    for (const secret of [...secrets, ...links]) {
      assert.ok(!text.includes(secret), `The ${place} holds ${secret}`)
    }
  }
})

test("nobody can open payment pages without end", async (t) => {
  const server = await startServer(t)
  const { session: headers } = await server.signUp("eve")
  const answers = await Promise.all(
    Array.from({ length: 70 }, () =>
      server.call("POST", `${base}/checkout`, { headers, body: month("pro") })
    )
  )
  const count = (status: number) =>
    answers.filter((answer) => answer.status === status).length
  assert.deepEqual([count(200), count(429)], [60, 10])
  // Someone else isn't held up by it.
  const ada = await server.signUp("ada")
  await server.must("POST", `${base}/checkout`, {
    headers: ada.session,
    body: month("pro"),
  })
})

/** What each of an organization's own routes takes, as `access` does. */
const manage = "billing:subscription.manage"
const inOrganization: Record<string, string> = {
  [`GET ${base}/account`]: "member",
  [`POST ${base}/account/refresh`]: manage,
  [`POST ${base}/checkout`]: manage,
  [`POST ${base}/subscription/change`]: manage,
  [`POST ${base}/subscription/cancel`]: manage,
  [`POST ${base}/subscription/resume`]: manage,
  [`POST ${base}/portal`]: manage,
  [`GET ${base}/invoices`]: manage,
  [`GET ${base}/invoices/{id}`]: manage,
}
const forOperators = [
  `GET ${base}/overview`,
  `GET ${base}/customers`,
  `GET ${base}/customers/{id}`,
  `POST ${base}/customers/refresh/{id}`,
  `POST ${base}/customers/cancel/{id}`,
  `POST ${base}/customers/resume/{id}`,
  `GET ${base}/customer-invoices`,
  `GET ${base}/customer-invoices/{id}`,
  `GET ${base}/mode`,
  `GET ${base}/setup`,
  `POST ${base}/setup/refresh-plans`,
  `GET ${base}/events`,
  `POST ${base}/events/retry/{id}`,
]
const inputs = {
  [`POST ${base}/checkout`]: month("pro"),
  [`POST ${base}/subscription/change`]: month("team"),
  [`POST ${base}/customers/cancel/{id}`]: { when: "now" },
}

test("an organization's billing is for its own people, by what their role allows", async (t) => {
  const { server, join, owner, inside, outcomes, id } =
    await startOrganization(t)
  await server.subscribe(inside(owner.session))
  const everything = {
    ...inOrganization,
    ...Object.fromEntries(forOperators.map((route) => [route, "operator"])),
  }
  const expected = (decide: (needs: string) => string) =>
    Object.fromEntries(
      Object.entries(everything).map(([route, needs]) => [route, decide(needs)])
    )
  assert.deepEqual(
    Object.keys(everything).sort(),
    server.reference.routes
      .map(({ name }) => name)
      .filter((name) => name.includes(base))
      .filter((name) => !/\/plans|\/webhooks/.test(name))
      .sort()
  )

  assert.deepEqual(
    await outcomes(everything, inside({}), inputs),
    expected(() => "unauthenticated")
  )
  const stranger = await server.signUp("stranger")
  assert.deepEqual(
    await outcomes(everything, inside(stranger.session), inputs),
    expected((needs) => (needs === "operator" ? "forbidden" : "no tenant"))
  )
  const viewer = await join("viewer", [])
  assert.deepEqual(
    await outcomes(everything, viewer.headers, inputs),
    expected((needs) => (needs === "member" ? "allowed" : "forbidden"))
  )
  const biller = await join("biller", [manage])
  const second = await join("second", "owner")
  for (const { headers } of [biller, second]) {
    // Even an owner's role runs one organization, not the app.
    assert.deepEqual(
      await outcomes(everything, headers, inputs),
      expected((needs) => (needs === "operator" ? "forbidden" : "allowed"))
    )
  }

  // The app's operators see every customer, but can't act as one of them.
  const operator = await server.signUpWith("operator", [
    "billing:customers.read",
    "billing:customers.manage",
  ])
  assert.deepEqual(
    await outcomes(everything, inside(operator.session), inputs),
    expected((needs) => (needs === "operator" ? "allowed" : "no tenant"))
  )
  await server.must("GET", `${base}/customers/${id}`, {
    headers: operator.session,
  })
})

test("one organization's invoices don't exist for another", async (t) => {
  const { server, owner, inside, create } = await startOrganization(t)
  await server.subscribe(inside(owner.session))
  const [invoice] = await invoicesOf(server, inside(owner.session))
  const eve = await server.signUp("eve")
  const { "def9-tenant": tenant } = await create(eve.session, "Globex")
  const headers = { ...eve.session, "def9-tenant": tenant }
  assert.deepEqual(await invoicesOf(server, headers), [])
  assert.equal((await accountOf(server, headers)).plan.id, "free")
  // As a customer too, Eve gets as far as anyone could.
  await server.subscribe(headers)
  const own = await invoicesOf(server, headers)
  assert.ok(own.length === 1 && own[0].id !== invoice.id)
  const { status, code } = await server.call(
    "GET",
    `${base}/invoices/${invoice.id}`,
    { headers }
  )
  assert.deepEqual([status, code], [404, "INVOICE_NOT_FOUND"])
})
