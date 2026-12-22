import { defineModule } from "@def9/core"
import { z } from "zod"

import { contract } from "./contract.ts"
import {
  billingEnv,
  isLoopback,
  secretKeySchema,
  webAddressSchema,
  webhookSecretSchema,
} from "./env.ts"
import { plansSchema } from "./plans.ts"

export { billingEnv } from "./env.ts"

const billingOptionsSchema = z
  .strictObject({
    plans: plansSchema
      .default([{ id: "free", name: "Free", features: [], limits: {} }])
      .describe(
        "What people can subscribe to, in the order to show them. Defaults to one free plan."
      ),
    stripe: z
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
      })
      .refine(
        ({ apiUrl, secretKey }) =>
          !apiUrl ||
          !secretKey?.includes("_live_") ||
          isLoopback(new URL(apiUrl)),
        {
          path: ["apiUrl"],
          message:
            "A live key only goes to Stripe, or to a stand-in on this machine. Remove apiUrl.",
        }
      )
      .prefault({})
      .describe("The Stripe account that takes the payments."),
    appUrl: webAddressSchema
      .optional()
      .transform((url) => url ?? billingEnv.values().DEF9_BILLING_APP_URL)
      .describe(
        "Where Stripe sends people back to, such as https://app.example.com. Defaults to DEF9_BILLING_APP_URL."
      ),
    returnOrigins: z
      .array(webAddressSchema.transform((value) => new URL(value).origin))
      .default([])
      .describe(
        "Other sites Stripe may send people back to, such as https://api.example.com for the admin. The address in appUrl is always allowed, and so is localhost with a test key."
      ),
    checkout: z
      .strictObject({
        promotionCodes: z
          .boolean()
          .default(false)
          .describe("Lets people enter a promotion code from Stripe."),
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
      .prefault({})
      .describe("What Stripe's payment page offers."),
  })
  .describe("Options for installing the billing module.")

export type BillingOptions = z.output<typeof billingOptionsSchema>

/**
 * Billing: people subscribe to plans and pay through Stripe. With the
 * organizations module installed, each organization has a subscription of its
 * own. Without it, each person does.
 */
const billing = defineModule({
  id: "billing",
  contract,
  options: billingOptionsSchema,
  env: billingEnv,
  server: () => import("./server/handlers.ts"),
  admin: () => import("./admin/index.ts"),
  migrations: () => import("./server/migrations.ts"),
})

export default billing
