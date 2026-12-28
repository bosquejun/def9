import { defineModule } from "@def9/core"
import { z } from "zod"

import { contract } from "./contract.ts"
import { billingEnv, webAddressSchema } from "./env.ts"
import { pagesSchema } from "./pages.ts"
import { plansSchema } from "./plans.ts"
import { paymentProviderSchema } from "./provider.ts"
import { stripe } from "./stripe/index.ts"

export { billingEnv } from "./env.ts"
export { definePlans } from "./plans.ts"

const billingOptionsSchema = z
  .strictObject({
    plans: plansSchema
      .default([{ id: "free", name: "Free", features: [], limits: {} }])
      .describe(
        "What people can subscribe to, in the order to show them. Defaults to one free plan."
      ),
    provider: paymentProviderSchema
      .default(() => stripe())
      .describe(
        "Who takes the payments: stripe() from @def9/billing/stripe, which is also the default."
      ),
    appUrl: webAddressSchema
      .optional()
      .transform((url) => url ?? billingEnv.values().DEF9_BILLING_APP_URL)
      .describe(
        "Where people come back to after they pay, such as https://app.example.com. Defaults to DEF9_BILLING_APP_URL."
      ),
    returnPages: pagesSchema.describe(
      "Built-in payment result screens and optional continueTo path. Set false to serve your own."
    ),
    returnOrigins: z
      .array(webAddressSchema.transform((value) => new URL(value).origin))
      .default([])
      .describe(
        "Other sites people may come back to, such as https://api.example.com for the admin. The address in appUrl is always allowed, and so is localhost with a test key."
      ),
    checkout: z
      .strictObject({
        promotionCodes: z
          .boolean()
          .default(false)
          .describe(
            "Lets people enter a promotion code you made at the provider."
          ),
      })
      .prefault({})
      .describe("What the payment page offers."),
  })
  .superRefine(({ plans, provider: { name, maxPaidPlans } }, context) => {
    const paid = plans.filter(({ prices }) => prices).length
    if (maxPaidPlans === undefined || paid <= maxPaidPlans) return
    context.addIssue({
      code: "custom",
      path: ["plans"],
      message: `List at most ${maxPaidPlans} plans with prices, which is what ${name} can offer to switch between.`,
    })
  })
  .describe("Options for installing the billing module.")

export type BillingOptions = z.output<typeof billingOptionsSchema>

/**
 * Billing: people subscribe to plans and pay through a provider. With the
 * organizations module installed, each organization has a subscription of its
 * own. Without it, each person does.
 */
const billing = defineModule({
  id: "billing",
  contract,
  options: billingOptionsSchema,
  env: billingEnv,
  publicFiles: async (options: unknown, appearance?: unknown) =>
    (await import("./server/pages.ts")).publicFiles(options, appearance),
  server: () => import("./server/handlers.ts"),
  admin: () => import("./admin/index.ts"),
  migrations: () => import("./server/migrations.ts"),
})

export default billing
