import { z } from "zod"

import { billingEnv, isLoopback } from "../env.ts"
import { isLiveKey, secretKeySchema, webhookSecretSchema } from "./keys.ts"

export const stripeOptionsSchema = z
  .strictObject({
    secretKey: secretKeySchema
      .optional()
      .transform(
        (key) => key ?? billingEnv.values().DEF9_BILLING_STRIPE_SECRET_KEY
      )
      .describe(
        "Defaults to DEF9_BILLING_STRIPE_SECRET_KEY. Keep it out of the code."
      ),
    webhookSecret: webhookSecretSchema
      .optional()
      .transform(
        (secret) =>
          secret ?? billingEnv.values().DEF9_BILLING_STRIPE_WEBHOOK_SECRET
      )
      .describe(
        "Defaults to DEF9_BILLING_STRIPE_WEBHOOK_SECRET. Keep it out of the code."
      ),
    apiUrl: z
      .url({ protocol: /^https?$/ })
      .optional()
      .describe(
        "The address of a stand-in for Stripe's API, for tests. With a live key, it has to be on this machine."
      ),
    managedPayments: z
      .literal(false)
      .optional()
      .describe(
        "Set false to disable Managed Payments for Checkout sessions created by this app. Omit to use the Stripe account default."
      ),
    automaticTax: z
      .boolean()
      .default(false)
      .describe(
        "Has Stripe Tax work out sales tax, VAT or GST. Set up Stripe Tax first."
      ),
    taxIds: z
      .boolean()
      .default(false)
      .describe("Asks businesses for a tax ID, to show on invoices."),
  })
  .refine(
    ({ apiUrl, secretKey }) =>
      !apiUrl ||
      !secretKey ||
      !isLiveKey(secretKey) ||
      isLoopback(new URL(apiUrl)),
    {
      path: ["apiUrl"],
      message:
        "A live key only goes to Stripe, or to a stand-in on this machine. Remove apiUrl.",
    }
  )
  .describe("The Stripe account that takes the payments.")

export type StripeOptions = z.output<typeof stripeOptionsSchema>
