import type { z } from "zod"

import { paymentProviderSchema } from "../provider.ts"
import { isLiveKey } from "./keys.ts"
import { stripeOptionsSchema } from "./options.ts"

/**
 * Takes payments with Stripe. With no options, the key and the signing secret
 * come from the environment.
 */
export function stripe(options: z.input<typeof stripeOptionsSchema> = {}) {
  const settings = stripeOptionsSchema.parse(options)
  const { secretKey, webhookSecret } = settings
  const live = !secretKey || isLiveKey(secretKey)
  return paymentProviderSchema.parse({
    id: "stripe",
    name: "Stripe",
    ready: secretKey !== undefined,
    live,
    hearsEvents: webhookSecret !== undefined,
    variables: {
      key: "DEF9_BILLING_STRIPE_SECRET_KEY",
      webhookSecret: "DEF9_BILLING_STRIPE_WEBHOOK_SECRET",
    },
    // Stripe's customer portal lets people switch between this many products.
    maxPaidPlans: 10,
    isCustomerId: (text) => text.startsWith("cus_"),
    customerUrl: (id) =>
      `https://dashboard.stripe.com/${live ? "" : "test/"}customers/${encodeURIComponent(id)}`,
    connect: async ({ memory }) => {
      const { connectStripe } = await import("./client.ts")
      return connectStripe(settings, memory)
    },
  } satisfies z.input<typeof paymentProviderSchema>)
}
