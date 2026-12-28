// Runs the sample app with a stand-in for Stripe, and gives it a customer in
// every state billing knows. Nothing leaves this computer or costs money.
import { randomUUID } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import {
  startStripe,
  stripeWebhookSecret,
} from "../tests/support/src/stripe/index.ts"
import { apiClient, startServer } from "./app-server.mjs"

const day = 86_400
const password = randomUUID()
export const people = {
  /** Runs the app. */
  admin: { email: "admin@example.test", password },
  /** Owns every organization. */
  owner: { email: "dana@example.test", password },
  /** Belongs to Harbor Coffee, but can't manage its billing. */
  member: { email: "kim@example.test", password },
}

function addPrices({ addPrice }) {
  for (const [plan, unit_amount] of [
    ["pro", 1900],
    ["team", 4900],
  ]) {
    const product = `prod_${plan}`
    const id = `price_${plan}`
    addPrice({
      product,
      id: `${id}_month`,
      lookup_key: `${plan}_monthly`,
      unit_amount,
    })
    addPrice({
      product,
      id: `${id}_year`,
      lookup_key: `${plan}_yearly`,
      unit_amount: unit_amount * 10,
      interval: "year",
    })
  }
  addPrice({ product: "prod_old", id: "price_old", unit_amount: 900 })
}

/** Passes on what happens in the stand-in, as Stripe does. */
function forwardEvents(stripe, base) {
  const sending = new Set()
  stripe.store.listeners.add((event) => {
    const { body, signature } = stripe.deliver(event)
    const sent = fetch(`${base}/api/v1/billing/webhooks/payments`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": signature,
      },
      body,
    }).finally(() => sending.delete(sent))
    sending.add(sent)
  })
  return () => Promise.all(sending)
}

/**
 * Starts the app with its first admin. `addCustomers()` fills it, and
 * `settled()` waits until the app handled everything Stripe said.
 */
export async function startBillingApp({ port = 0 } = {}) {
  const directory = mkdtempSync(join(tmpdir(), "def9-billing-"))
  const stripe = await startStripe()
  addPrices(stripe.store)
  const token = randomUUID()
  const server = await startServer({
    cwd: new URL("../apps/sample/", import.meta.url),
    token,
    env: {
      DEF9_PORT: String(port),
      DEF9_SQLITE_PATH: join(directory, "app.sqlite"),
      DEF9_SAMPLE_STRIPE_URL: stripe.url,
      DEF9_BILLING_STRIPE_SECRET_KEY: stripe.key,
      DEF9_BILLING_STRIPE_WEBHOOK_SECRET: stripeWebhookSecret,
    },
  })
  const { base } = server
  const allSent = forwardEvents(stripe, base)
  const admin = apiClient(base)
  await admin("auth/setup", { ...people.admin, token })
  await admin("auth/sign-in", people.admin)

  async function settled() {
    await allSent()
    for (let tries = 0; tries < 200; tries++) {
      const waiting = await admin("billing/events?status=pending&limit=1")
      if (!waiting.length) return
      await delay(50)
    }
    throw new Error("The app never handled Stripe's events")
  }

  return {
    base,
    stripe,
    admin,
    settled,
    addCustomers: () => addCustomers({ base, stripe, admin, settled }),
    async close() {
      await server.close()
      await stripe.close()
      rmSync(directory, { recursive: true, force: true })
    },
  }
}

async function addCustomers({ base, stripe: { store }, admin, settled }) {
  const owner = apiClient(base)
  await owner("auth/sign-up", { ...people.owner, name: "Dana Reyes" })

  const organization = async (name) =>
    (await owner("organizations", { name })).id
  async function subscribed(name, plan, interval = "month") {
    const tenant = await organization(name)
    const { url } = await owner(
      "billing/checkout",
      { plan, interval, returnTo: `${base}/admin` },
      "POST",
      { tenant }
    )
    return { id: tenant, subscription: store.pay(url).subscription }
  }
  const changed = (subscription, values) => {
    Object.assign(subscription, values)
    store.emit("customer.subscription.updated", subscription)
  }

  const fresh = await organization("Saffron Kitchen")
  const active = await subscribed("Harbor Coffee", "team")
  const now = Math.floor(Date.now() / 1000)
  // It has paid for over a year.
  for (let months = 14; months > 0; months--) {
    const invoice = store.bill(active.subscription)
    invoice.created = now - months * 30 * day
    invoice.status_transitions.paid_at = invoice.created
  }
  changed(active.subscription, {})
  const trial = await subscribed("Kestrel Labs", "pro", "year")
  const late = await subscribed("Juniper Studio", "team")
  store.failPayment(late.subscription.id)
  const unpaid = await subscribed("Lantern Press", "team")
  store.failPayment(unpaid.subscription.id)
  store.giveUp(unpaid.subscription.id, "unpaid")
  const ending = await subscribed("Mosaic Health", "team", "year")
  const ended = await subscribed("Orchard Supply", "team")
  store.end(ended.subscription.id)
  const unknown = await subscribed("Pinecone Games", "team")
  unknown.subscription.items.data[0].price = store.prices.get("price_old")
  changed(unknown.subscription, {})
  const incomplete = await subscribed("Quarry Works", "team")
  store.failPayment(incomplete.subscription.id)
  changed(incomplete.subscription, { status: "incomplete" })
  const paused = await subscribed("Redwood Cycling", "team")
  changed(paused.subscription, { status: "paused" })
  await settled()
  await owner("billing/subscription/cancel", {}, "POST", { tenant: ending.id })

  // Enough to open the admin, and nothing in it.
  const role = await owner("auth/roles", { name: "Member" }, "POST", {
    tenant: active.id,
  })
  await owner(
    `auth/roles/permissions/${role.id}`,
    { permissions: ["admin:access"] },
    "PUT",
    { tenant: active.id }
  )
  const invite = await owner(
    "organizations/current/invites",
    { roleId: role.id },
    "POST",
    { tenant: active.id }
  )
  const member = apiClient(base)
  await member("auth/sign-up", { ...people.member, name: "Kim Osei" })
  await member("organizations/invites/accept", { token: invite.token })
  await settled()
  return {
    fresh,
    active: active.id,
    trial: trial.id,
    late: late.id,
    unpaid: unpaid.id,
    ending: ending.id,
    ended: ended.id,
    unknown: unknown.id,
    incomplete: incomplete.id,
    paused: paused.id,
  }
}
