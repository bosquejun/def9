import assert from "node:assert/strict"
import { test } from "node:test"

import billing from "@def9/billing"
import { on } from "@def9/core"

import { startBilling } from "./support/app.ts"

const { events } = billing.contract

/** Every billing event, written down as the app's listeners hear it. */
function listenToAll() {
  const heard: { name: string; payload: Record<string, unknown> }[] = []
  const listeners = Object.entries(events).map(([name, event]) =>
    on(event, {
      name: `hear${name}`,
      run: async (payload: Record<string, unknown>) => {
        heard.push({ name, payload })
      },
    })
  )
  return {
    listeners,
    /** What was heard since the last time. */
    take: () => heard.splice(0),
  }
}

test("the app hears once about each thing that happens", async (t) => {
  const { listeners, take } = listenToAll()
  const app = await startBilling(t, { listeners })
  const { store } = app.stripe
  const settle = async () => {
    await app.deliver()
    await app.app.jobs.run()
    return take()
  }
  const ada = await app.signUp("Ada")
  const { id } = await app.subscribe({ as: ada })
  await app.app.jobs.run()
  const [invoice] = store.invoices.values()
  const { customer: who } = await app.account({ as: ada })
  const customer = { customerId: who.id, customerType: "user" }
  const pro = { planId: "pro", interval: "month" }
  const byName = (list: ReturnType<typeof take>) =>
    [...list].sort((a, b) => a.name.localeCompare(b.name))
  assert.deepEqual(byName(take()), [
    {
      name: "invoicePaid",
      payload: {
        ...customer,
        invoiceId: invoice.id,
        amount: 1900,
        currency: "USD",
      },
    },
    {
      name: "subscriptionStarted",
      payload: { ...customer, ...pro, trialEndsAt: null },
    },
  ])

  // The same news again is no news.
  for (const event of store.events) await app.sendEvent(event)
  await app.post("/billing/account/refresh", {}, { as: ada })
  assert.deepEqual(await settle(), [])

  await app.post("/billing/subscription/cancel", {}, { as: ada })
  const [canceled, ...others] = await settle()
  assert.deepEqual(others, [])
  assert.equal(canceled.name, "subscriptionChanged")
  assert.ok(canceled.payload.endsAt)
  assert.deepEqual(canceled.payload.previous, {
    ...pro,
    status: "active",
    endsAt: null,
  })
  await app.post("/billing/subscription/resume", {}, { as: ada })
  await settle()

  const failed = store.failPayment(id)
  const late = byName(await settle())
  assert.deepEqual(
    late.map(({ name }) => name),
    ["paymentFailed", "subscriptionChanged"]
  )
  assert.deepEqual(late[0].payload, {
    ...customer,
    invoiceId: failed.id,
    amount: 1900,
    currency: "USD",
    attempt: 1,
    nextAttemptAt: new Date(
      (failed.next_payment_attempt ?? 0) * 1000
    ).toISOString(),
  })
  assert.equal(late[1].payload.status, "past_due")
  store.retryPayment(failed.id, false)
  const [second] = await settle()
  assert.equal(second.payload.attempt, 2)
  store.retryPayment(failed.id, true)
  assert.deepEqual(
    byName(await settle()).map(({ name }) => name),
    ["invoicePaid", "subscriptionChanged"]
  )

  store.end(id)
  assert.deepEqual(await settle(), [
    { name: "subscriptionEnded", payload: { ...customer, ...pro } },
  ])
})

test("a trial starts a subscription, but nothing is paid yet", async (t) => {
  const { listeners, take } = listenToAll()
  const app = await startBilling(t, {
    listeners,
    options: {
      plans: [
        {
          id: "pro",
          name: "Pro",
          prices: { month: "pro_monthly" },
          trialDays: 7,
        },
      ],
    },
  })
  const ada = await app.signUp("Ada")
  // Without a free plan, someone who doesn't pay has nothing.
  const before = await app.account({ as: ada })
  assert.equal(before.plan, null)
  assert.deepEqual(before.limits, {})
  await app.subscribe({ as: ada })
  await app.app.jobs.run()
  const heard = take()
  assert.deepEqual(
    heard.map(({ name }) => name),
    ["subscriptionStarted"]
  )
  assert.ok(heard[0].payload.trialEndsAt)
})

test("a listener that fails is tried again, without a second event", async (t) => {
  let tries = 0
  const app = await startBilling(t, {
    listeners: [
      on(events.subscriptionStarted, {
        name: "provision",
        run: async () => {
          tries += 1
          if (tries === 1) throw new Error("Not yet")
        },
      }),
    ],
  })
  await app.subscribe({ as: await app.signUp("Ada") })
  await app.app.jobs.run()
  await app.app.jobs.run({ now: new Date(Date.now() + 3_600_000) })
  assert.equal(tries, 2)
})
