import assert from "node:assert/strict"
import { test } from "node:test"
import billing from "@def9/billing"
import { Account } from "@def9/billing/contract"
import { outcome, readIntent, resultOf } from "../dist/client/return.js"

const plan = { id: "supporter", name: "Supporter" }
const intent = {
  action: "subscribed",
  customer: "u",
  organization: false,
  started: 10,
  plan: plan.id,
  interval: "month",
  previous: null,
  previousInterval: null,
} as const
const account = Account.parse({
  customer: { id: "u", type: "user" },
  plan: {
    ...plan,
    features: [],
    limits: {},
    description: null,
    prices: [],
    free: false,
    trialDays: 14,
  },
  subscription: {
    plan,
    status: "trialing",
    interval: "month",
    amount: 500,
    currency: "USD",
    periodEndsAt: null,
    trialEndsAt: null,
    endsAt: null,
    cancelsAtOnce: false,
  },
  payment: null,
  ended: null,
  limits: {},
  trialAvailable: false,
  canManage: true,
  canPay: true,
  testMode: true,
  provider: { id: "stripe", name: "Stripe" },
})

test("only verified matching transitions confirm checkout", () => {
  const free = { ...account, subscription: null, plan: null }
  assert.equal(resultOf(account, "subscribed", intent), "trial")
  assert.equal(
    resultOf(
      {
        ...account,
        subscription: { ...account.subscription!, status: "active" },
      },
      "subscribed",
      intent
    ),
    "active"
  )
  assert.equal(resultOf(free, "subscribed", intent), "pending")
  assert.equal(resultOf(free, "canceled", intent), "canceled")
  assert.equal(resultOf(account, "canceled", intent), "neutral")
  assert.equal(resultOf(account, "subscribed"), "neutral")
  assert.equal(
    resultOf(account, "subscribed", { ...intent, customer: "someone-else" }),
    "neutral"
  )
  assert.equal(
    resultOf(account, "subscribed", { ...intent, interval: "year" }),
    "pending"
  )
  assert.equal(
    resultOf(account, "changed", {
      ...intent,
      action: "changed",
      previous: "supporter",
      previousInterval: "year",
    }),
    "changed"
  )
  assert.equal(
    resultOf(account, "updated", { ...intent, action: "updated" }),
    "neutral"
  )
  assert.equal(
    resultOf(
      {
        ...account,
        payment: {
          invoiceId: "inv",
          amountDue: 500,
          currency: "USD",
          nextAttemptAt: null,
        },
      },
      "updated",
      intent
    ),
    "due"
  )
})

test("reject duplicate hints and stale or malformed intents", () => {
  assert.equal(outcome("?billing=subscribed"), "subscribed")
  assert.equal(outcome("?billing=subscribed&billing=changed"), undefined)
  assert.equal(outcome("?billing=success"), undefined)
  assert.deepEqual(readIntent(JSON.stringify(intent), 11), intent)
  assert.equal(readIntent(JSON.stringify(intent), 1800010), undefined)
  assert.equal(readIntent("{"), undefined)
})

test("exact public pages include only public configuration and can be disabled", async () => {
  const options = billing({
    returnPages: { continueTo: "/dashboard" },
    appUrl: "https://private.test",
  }).options
  const files = await billing.publicFiles(options, {
    title: 'Example "Store"',
    branding: {
      logo: "/mark.svg",
      colors: { primary: "#112233", foreground: "#ffffff" },
    },
  })
  const pages = files.filter((f) => f.type === "text/html")
  assert.deepEqual(
    pages.map((f) => f.path),
    [
      "return",
      "success",
      "failed",
      "canceled",
      "pending",
      "error",
      "test-return",
    ].map((p) => "/billing/" + p)
  )
  const html = pages[0].body.toString()
  assert.ok(!html.includes("private.test"))
  assert.ok(html.includes("%2Fmark.svg"))
  assert.ok(
    files.some(
      (f) =>
        f.type === "text/css" && f.body.toString().includes("--primary:#112233")
    )
  )
  assert.throws(() =>
    billing({ returnPages: { ...{ brand: "Separate name" }, continueTo: "/" } })
  )
  assert.ok(html.includes("Example%20%5C%22Store%5C%22"))
  for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g))
    assert.ok(files.some((file) => file.path === path))
  assert.deepEqual(
    await billing.publicFiles(billing({ returnPages: false }).options),
    []
  )
  assert.throws(() => billing({ returnPages: { continueTo: "//example.org" } }))
})

test("Stripe checkout results are scoped to the signed-in payer and customer", async () => {
  const { checkoutCalls } = await import("../dist/stripe/checkout.js")
  const session = {
    customer: "cus_A",
    client_reference_id: "u",
    mode: "subscription",
    status: "complete",
    payment_status: "paid",
    amount_total: 500,
    invoice: {
      status: "paid",
      amount_paid: 500,
      attempt_count: 1,
      amount_remaining: 0,
    },
    subscription: { status: "active" },
  }
  const { readCheckout } = checkoutCalls(
    { find: async () => session } as unknown as Parameters<
      typeof checkoutCalls
    >[0],
    {} as Parameters<typeof checkoutCalls>[1]
  )
  const read = (customer = "cus_A", payer = "u") =>
    readCheckout!("cs_test_1", customer, payer)
  assert.equal(await read("cus_B"), "unverified")
  assert.equal(await read("cus_A", "other"), "unverified")
  assert.equal(await read(), "paid")
  session.invoice.amount_paid = 0
  session.amount_total = 0
  assert.equal(await read(), "completed")
  session.subscription.status = "trialing"
  session.payment_status = "no_payment_required"
  assert.equal(await read(), "trial")
  session.payment_status = "unpaid"
  session.subscription.status = "active"
  session.invoice.status = "open"
  session.invoice.amount_remaining = 500
  assert.equal(await read(), "pending")
  session.subscription.status = "past_due"
  assert.equal(await read(), "failed")
  for (const checkoutResult of [
    "paid",
    "failed",
    "pending",
    "unverified",
  ] as const) {
    assert.equal(
      resultOf({ ...account, checkoutResult }, "subscribed", intent),
      checkoutResult === "unverified" ? "neutral" : checkoutResult
    )
  }
})

test("workspace navigation requires a verified managed checkout", async () => {
  const { returnTenant, workspaceLink } =
    await import("../dist/client/return.js")
  const template = "/teams/:organizationId/home"
  assert.equal(returnTenant("?organization=org_A"), "org_A")
  assert.equal(returnTenant("?organization=org_A&organization=org_B"), null)
  assert.equal(returnTenant("?organization=../bad"), null)
  const org = {
    ...account,
    canManage: true,
    customer: { type: "organization" as const, id: "org_A" },
    organizationName: "Acme",
    checkoutResult: "paid" as const,
  }
  assert.deepEqual(workspaceLink(org, template), {
    name: "Acme",
    href: "/teams/org_A/home",
  })
  assert.equal(
    workspaceLink({ ...org, checkoutResult: "unverified" }, template),
    undefined
  )
  assert.equal(workspaceLink({ ...org, canManage: false }, template), undefined)
  assert.equal(workspaceLink(account, template), undefined)
  assert.doesNotThrow(() =>
    billing({ returnPages: { organizationContinueTo: template } })
  )
  for (const path of [
    "//host/:organizationId",
    "/../:organizationId",
    "/teams/:organizationId/:organizationId",
    "/teams",
  ])
    assert.throws(() =>
      billing({ returnPages: { organizationContinueTo: path } })
    )
})
