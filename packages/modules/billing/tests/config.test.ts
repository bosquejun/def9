import assert from "node:assert/strict"
import { test } from "node:test"

import billing, { definePlans } from "@def9/billing"
import { formatMoney } from "@def9/billing/client"
import { stripe } from "@def9/billing/stripe"
import { defineConfig } from "@def9/core"
import { databaseDrift } from "@def9/core/server"
import { ZodError } from "zod"

import { plans, startBilling } from "./support/app.ts"

type Options = NonNullable<Parameters<typeof billing>[0]>

function refusal(options: Options | (() => unknown)) {
  try {
    if (typeof options === "function") options()
    else billing(options)
  } catch (error) {
    assert.ok(error instanceof ZodError || error instanceof Error)
    return error.message
  }
  assert.fail(`Expected a refusal of ${JSON.stringify(options)}`)
}

test("mistakes in the config stop the app before anyone pays", () => {
  const [free, pro] = plans
  const paid = { id: "a", name: "A", prices: { month: "a" } }
  for (const [options, expected] of [
    [{ plans: [] }, /at least one plan/],
    [{ plans: [free, { ...free, id: "other" }] }, /Only one plan can be free/],
    [{ plans: [paid, { ...paid, prices: { month: "b" } }] }, /Two plans use a/],
    [{ plans: [paid, { ...paid, id: "b" }] }, /a already uses the price a/],
    [{ plans: [free, { ...pro, limits: {} }] }, /Set the limit projects here/],
    [{ plans: [{ ...free, trialDays: 7 }] }, /Only a plan with prices/],
    [{ plans: [{ ...paid, prices: {} }] }, /Give a price for a month/],
    [{ plans: [{ ...paid, id: "Pro Plan" }] }, /plan ID in lowercase/],
    [
      {
        plans: Array.from({ length: 11 }, (_, index) => ({
          id: `p${index}`,
          name: "P",
          prices: { month: `p${index}` },
        })),
      },
      /at most 10 plans with prices/,
    ],
    [() => stripe({ secretKey: "pk_test_abc" }), /publishable key/],
    [() => stripe({ secretKey: "secret" }), /Expected a Stripe secret key/],
    [() => stripe({ webhookSecret: "sk_test_abc" }), /starts with whsec_/],
    [{ appUrl: "http://app.example.test" }, /Use https/],
    [{ appUrl: "app.example.test" }, /Expected an address with https/],
    [{ returnOrigins: ["ftp://example.test"] }, /https/],
    [
      () =>
        stripe({
          secretKey: ["sk", "live", "abc"].join("_"),
          apiUrl: "https://stand-in.example.test",
        }),
      /A live key only goes to Stripe/,
    ],
  ] as [Options | (() => unknown), RegExp][]) {
    assert.match(refusal(options), expected)
  }
})

test("definePlans checks the plans where they are written", () => {
  const free = { id: "free", name: "Free" }
  const written = definePlans([free])
  assert.deepEqual(written, [{ ...free, features: [], limits: {} }])
  // What it returns goes into the module unchanged.
  assert.deepEqual(billing({ plans: written }).options?.plans, written)
  assert.throws(
    () => definePlans([free, { id: "other", name: "Other" }]),
    /Only one plan can be free/
  )
})

test("every kind of Stripe key that can take payments is accepted", () => {
  for (const kind of ["sk", "rk", "rkcs"]) {
    for (const mode of ["test", "live"]) {
      const provider = stripe({
        secretKey: [kind, mode, "abc"].join("_"),
      })
      assert.equal(provider.live, mode === "live")
      billing({ provider })
    }
  }
})

test("billing() works as it is, with a free plan and no key", async (t) => {
  const app = await startBilling(t, {
    options: { plans: undefined, appUrl: undefined, provider: undefined },
  })
  const account = await app.account({ as: await app.signUp("Ada") })
  assert.equal(account.plan.id, "free")
  assert.deepEqual(account.limits, {})
})

test("the tables match the models", async (t) => {
  const app = await startBilling(t)
  await app.subscribe({ as: await app.signUp("Ada") })
  assert.deepEqual(await databaseDrift(app.config), [])
})

test("amounts are written the way their currency counts", () => {
  const show = (amount: number, currency: string, options = {}) =>
    formatMoney({ amount, currency }, { locale: "en-US", ...options })
      // Some languages put a space here that never breaks.
      .replaceAll(/\s/g, " ")
  assert.equal(show(1900, "USD"), "$19")
  assert.equal(show(1950, "USD"), "$19.50")
  assert.equal(show(1900, "usd", { decimals: true }), "$19.00")
  assert.equal(show(-500, "USD"), "-$5")
  assert.equal(show(1950, "EUR", { locale: "de-DE" }), "19,50 €")
  // Yen has no smaller unit, and Stripe counts dinars in thousandths.
  assert.equal(show(1900, "JPY"), "¥1,900")
  assert.equal(show(1950, "KWD"), "KWD 1.950")
  // These have none either, but Stripe counts them in hundredths.
  assert.equal(show(190000, "UGX"), "UGX 1,900")
  assert.equal(show(190000, "ISK"), "ISK 1,900")
})

test("defineConfig checks the environment with the rest", () => {
  const before = process.env.DEF9_BILLING_STRIPE_SECRET_KEY
  process.env.DEF9_BILLING_STRIPE_SECRET_KEY = "pk_test_oops"
  try {
    assert.throws(
      () => defineConfig({ modules: [billing()] }),
      /publishable key/
    )
  } finally {
    if (before === undefined) delete process.env.DEF9_BILLING_STRIPE_SECRET_KEY
    else process.env.DEF9_BILLING_STRIPE_SECRET_KEY = before
  }
})
