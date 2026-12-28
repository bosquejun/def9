import assert from "node:assert/strict"
import { test } from "node:test"

import billing from "@def9/billing"
import { bind } from "@def9/core"

import { appUrl, startBilling } from "./support/app.ts"

const { resolveCustomer } = billing.contract.gaps
const month = { plan: "pro", interval: "month" }

test("the app can say what a customer is called in Stripe", async (t) => {
  const seen: unknown[] = []
  const app = await startBilling(t, {
    bindings: [
      bind(resolveCustomer, async (input) => {
        seen.push(input)
        return { name: "Ada Lovelace", email: "Bills@Example.test" }
      }),
    ],
  })
  const ada = await app.signUp("Ada")
  await app.checkout({ as: ada })
  const { customer } = await app.account({ as: ada })
  assert.deepEqual(seen, [
    {
      id: customer.id,
      type: "user",
      user: { id: customer.id, name: "Ada", email: "ada@example.test" },
    },
  ])
  const [stored] = app.stripe.store.customers.values()
  assert.equal(stored.name, "Ada Lovelace")
  assert.equal(stored.email, "Bills@Example.test")
})

test("a customer without a name can still pay", async (t) => {
  const app = await startBilling(t, {
    bindings: [
      bind(resolveCustomer, async () => {
        throw new Error("The directory is down")
      }),
    ],
  })
  const page = await app.checkout({ as: await app.signUp("Ada") })
  assert.equal(page.status, 200)
  const [stored] = app.stripe.store.customers.values()
  assert.equal(stored.name, null)
  assert.ok(app.logs.some(({ message }) => /has no name/.test(message)))
})

test("Stripe only sends people back to addresses the config lists", async (t) => {
  const app = await startBilling(t, {
    options: { returnOrigins: ["https://admin.example.test"] },
  })
  const ada = await app.signUp("Ada")
  const returnsTo = async (returnTo?: string) => {
    const before = app.stripe.store.sessions.size
    const page = await app.checkout({ as: ada }, { ...month, returnTo })
    const last = [...app.stripe.store.sessions.values()].at(-1)
    if (page.status === 200) return last?.request.success_url
    // Stripe never hears of an address that isn't allowed.
    assert.equal(app.stripe.store.sessions.size, before)
    assert.equal(page.status, 400)
    return page.body.error.code
  }
  for (const [returnTo, expected] of [
    [
      undefined,
      `${appUrl}/billing/return?billing=subscribed&checkout_id={CHECKOUT_SESSION_ID}`,
    ],
    ["/settings/billing", `${appUrl}/settings/billing?billing=subscribed`],
    ["settings#plan", `${appUrl}/settings?billing=subscribed#plan`],
    [`${appUrl}/a?billing=x`, `${appUrl}/a?billing=subscribed`],
    [
      "https://admin.example.test/admin",
      "https://admin.example.test/admin?billing=subscribed",
    ],
    // A test key is for development, which happens on this machine.
    [
      "http://localhost:5173/billing",
      "http://localhost:5173/billing?billing=subscribed",
    ],
  ]) {
    assert.equal(await returnsTo(returnTo), expected)
  }
  for (const returnTo of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    "https://app.example.test.evil.example",
    "https://app.example.test@evil.example",
    "https://ada:secret@app.example.test",
    "http://app.example.test",
    "https://app.example.test:8443",
    "https://localhost.evil.example",
    "javascript:alert(1)",
    "data:text/html,hello",
  ]) {
    assert.equal(await returnsTo(returnTo), "RETURN_NOT_ALLOWED", returnTo)
  }
})

test("without the app's address, only this machine can be returned to", async (t) => {
  const app = await startBilling(t, { options: { appUrl: undefined } })
  const ada = await app.signUp("Ada")
  const to = (returnTo?: string) =>
    app.checkout({ as: ada }, { ...month, returnTo })
  assert.equal((await to()).body.error.code, "RETURN_NOT_ALLOWED")
  assert.equal((await to("/settings")).body.error.code, "RETURN_NOT_ALLOWED")
  assert.equal((await to("http://127.0.0.1:3000/")).status, 200)
  assert.ok(app.logs.some(({ message }) => /Set appUrl/.test(message)))
})

test("without a key nobody can pay, and everyone is on the free plan", async (t) => {
  const app = await startBilling(t, {
    stripeOptions: { secretKey: undefined, webhookSecret: undefined },
  })
  const ada = await app.signUp("Ada")
  const account = await app.account({ as: ada })
  assert.equal(account.plan.id, "free")
  assert.equal(account.canPay, false)
  assert.equal(account.testMode, false)
  const { body: listed } = await app.call("/billing/plans")
  assert.deepEqual(
    listed.data.map(({ id, prices }: { id: string; prices: [] }) => [
      id,
      prices,
    ]),
    [
      ["free", []],
      ["pro", []],
      ["team", []],
    ]
  )
  assert.equal(
    (await app.post("/billing/account/refresh", {}, { as: ada })).status,
    200
  )
  const refused = [
    await app.checkout({ as: ada }),
    await app.sendEvent(app.stripe.store.emit("invoice.paid", {})),
  ]
  assert.deepEqual(
    refused.map(({ status, body }) => [status, body.error.code]),
    // No price was ever read, so there is nothing to sell either.
    [
      [422, "PLAN_NOT_AVAILABLE"],
      [503, "BILLING_NOT_SET_UP"],
    ]
  )
  assert.equal(app.stripe.requests.length, 0)
})

test("while Stripe is down, people learn only that, and nothing is lost", async (t) => {
  const app = await startBilling(t)
  const ada = await app.signUp("Ada")
  await app.subscribe({ as: ada })
  const grace = await app.signUp("Grace")
  app.stripe.faults.failures = 1000
  const page = await app.checkout({ as: grace })
  assert.equal(page.status, 503)
  assert.equal(page.body.error.code, "PROVIDER_UNAVAILABLE")
  assert.equal(page.body.error.details, null)
  assert.match(page.body.error.message, /^The payment service didn't answer/)
  // Whoever pays keeps what they pay for.
  assert.equal((await app.account({ as: ada })).plan.id, "pro")
  assert.equal((await app.call("/billing/plans")).body.data.length, 3)

  app.stripe.faults.failures = 0
  assert.equal((await app.checkout({ as: grace })).status, 200)
  assert.equal(app.stripe.store.customers.size, 2)
})
