import type { TestContext } from "node:test"

import billing from "@def9/billing"
import { stripe as payWithStripe } from "@def9/billing/stripe"
import { startStripe, stripeWebhookSecret } from "@def9/test-support"

/** Where the app says it lives, and so where Stripe may send people back to. */
export const appUrl = "https://app.example.test"

/** What Stripe charges for the plans that aren't free. */
export const prices = {
  pro: {
    id: "price_pro_month",
    product: "prod_pro",
    lookup_key: "pro_monthly",
    unit_amount: 1900,
  },
  team: {
    id: "price_team_month",
    product: "prod_team",
    lookup_key: "team_monthly",
    unit_amount: 4900,
  },
}

/** The billing module, connected to a stand-in for Stripe. */
export async function startPayments(t: TestContext) {
  const stripe = await startStripe()
  t.after(() => stripe.close())
  for (const price of Object.values(prices)) stripe.store.addPrice(price)
  return {
    stripe,
    module: billing({
      plans: [
        { id: "free", name: "Free", limits: { members: 3 } },
        {
          id: "pro",
          name: "Pro",
          prices: { month: prices.pro.lookup_key },
          limits: { members: 4 },
        },
        {
          id: "team",
          name: "Team",
          prices: { month: prices.team.lookup_key },
          limits: { members: null },
        },
      ],
      appUrl,
      provider: payWithStripe({
        secretKey: stripe.key,
        webhookSecret: stripeWebhookSecret,
        apiUrl: stripe.url,
      }),
    }),
  }
}
