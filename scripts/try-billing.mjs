// Runs the sample app with a stand-in for Stripe, to click through billing
// without an account. Usage: node scripts/try-billing.mjs [port]
import { once } from "node:events"

import { people, startBillingApp } from "./billing-app.mjs"

const app = await startBillingApp({ port: Number(process.argv[2] ?? 39491) })
await app.addCustomers()
console.log(`
Billing is running with a stand-in for Stripe. Nothing is charged.

  ${app.base}/admin

  ${people.admin.email} runs the app, and sees every customer.
  ${people.owner.email} owns an organization in every state.
  ${people.member.email} belongs to one, but can't manage its billing.
  Password for all three: ${people.admin.password}

Press Ctrl+C to stop. Everything in it is then gone.
`)
await Promise.race([once(process, "SIGINT"), once(process, "SIGTERM")])
await app.close()
