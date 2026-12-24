import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import billing from "@def9/billing"
import { bind } from "@def9/core"

import { plans, startBilling } from "./support/app.ts"
import { startTill } from "./support/till.ts"

const { resolveCustomer } = billing.contract.extensionPoints
const [free, pro, team] = plans

/** An app that takes payments with something other than Stripe. */
async function startWithTill(t: TestContext) {
  const till = startTill()
  const app = await startBilling(t, {
    options: {
      provider: till.provider,
      plans: [free, { ...pro, prices: { month: "pro_monthly" } }, team],
    },
    // One accountant gets everyone's bills.
    bindings: [
      bind(resolveCustomer, async ({ user }) => ({
        name: user?.name ?? null,
        email: "bills@example.test",
      })),
    ],
  })
  async function subscribe(as: string) {
    const page = await app.checkout({ as })
    assert.equal(page.status, 200)
    const { status } = await app.send(
      JSON.stringify(till.pay(page.body.data.url))
    )
    assert.equal(status, 200)
    await app.app.jobs.run()
  }
  return { ...app, till, subscribe }
}

test("billing works with a provider that isn't Stripe", async (t) => {
  const app = await startWithTill(t)
  const ada = await app.signUp("Ada")
  const before = await app.account({ as: ada })
  assert.deepEqual(before.provider, { id: "till", name: "Till" })
  assert.equal(before.canPay, true)

  await app.subscribe(ada)
  const after = await app.account({ as: ada })
  assert.equal(after.plan.id, "pro")
  assert.equal(after.subscription.amount, 1900)
  assert.equal(app.stripe.requests.length, 0)

  const { body } = await app.call(`/billing/customers/${after.customer.id}`, {
    as: app.adminCookie,
  })
  assert.equal(body.data.providerCustomerId, "till_1")
  assert.equal(body.data.providerUrl, null)
})

test("payers who share the provider's customer keep their own plans", async (t) => {
  const app = await startWithTill(t)
  const ada = await app.signUp("Ada")
  const bob = await app.signUp("Bob")
  await app.subscribe(ada)
  assert.equal((await app.account({ as: ada })).plan.id, "pro")
  assert.equal((await app.account({ as: bob })).plan.id, "free")

  await app.subscribe(bob)
  assert.equal((await app.account({ as: bob })).plan.id, "pro")
  assert.equal(app.till.customers.size, 1)

  const canceled = await app.post(
    "/billing/subscription/cancel",
    {},
    { as: ada }
  )
  assert.equal(canceled.status, 200)
  assert.ok((await app.account({ as: ada })).subscription.endsAt)
  assert.equal((await app.account({ as: bob })).subscription.endsAt, null)
})

test("a plan can change at once, without a page to confirm it", async (t) => {
  const app = await startWithTill(t)
  const ada = await app.signUp("Ada")
  await app.subscribe(ada)
  const { status, body } = await app.post(
    "/billing/subscription/change",
    { plan: "team", interval: "month" },
    { as: ada }
  )
  assert.equal(status, 200)
  assert.deepEqual(body.data, { url: null })
  // Before any event arrives.
  assert.equal((await app.account({ as: ada })).plan.id, "team")
})

test("switching providers leaves the other one's customers alone", async (t) => {
  const paid = await startBilling(t)
  const ada = await paid.signUp("Ada")
  await paid.subscribe({ as: ada })

  const till = startTill()
  const { stripe, directory } = paid
  const other = await startBilling(t, {
    stripe,
    directory,
    options: { provider: till.provider },
  })
  assert.equal((await other.account({ as: ada })).plan.id, "free")
  assert.equal((await other.checkout({ as: ada })).status, 200)

  const back = await startBilling(t, { stripe, directory })
  assert.equal((await back.account({ as: ada })).plan.id, "pro")
})

test("only the Stripe folder uses Stripe's library", () => {
  const source = join(import.meta.dirname, "../src")
  const users = readdirSync(source, { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path))
    .filter((path) =>
      /from "stripe"|import\("stripe"\)/.test(
        readFileSync(join(source, path), "utf8")
      )
    )
  assert.ok(users.length > 0)
  assert.deepEqual(
    users.filter((path) => !path.startsWith("stripe/")),
    []
  )
})
