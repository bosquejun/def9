import { defineEnv } from "@def9/core"
import { z } from "zod"

export const secretKeySchema = z
  .string()
  .refine(
    (key) => !key.startsWith("pk_"),
    "This is a publishable key, which can't create payments. Use the secret key, which starts with sk_ or rk_."
  )
  .refine(
    // The Stripe CLI makes sandboxes whose keys start with rkcs_test_.
    (key) => /^pk_|^[rs]k[a-z]*_(?:test|live)_\S+$/.test(key),
    "Expected a Stripe secret key, which starts with sk_test_, sk_live_, rk_test_ or rk_live_."
  )

export const webhookSecretSchema = z
  .string()
  .regex(
    /^whsec_\S+$/,
    "Expected the signing secret of a Stripe webhook endpoint, which starts with whsec_."
  )

const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\]|[a-z0-9.-]+\.localhost)$/

/** Whether an address is on the machine that opens it. */
export function isLoopback(url: URL) {
  return loopback.test(url.hostname)
}

/** An address people are sent to, so it has to be HTTPS outside development. */
export const webAddressSchema = z
  .url({ protocol: /^https?$/, error: "Expected an address with https://" })
  .refine((value) => {
    const url = URL.parse(value)
    return !url || url.protocol === "https:" || isLoopback(url)
  }, "Use https://. Only localhost may use http://.")

/**
 * Environment variables the billing module reads. Values set in
 * `billing({ ... })` win over them.
 */
export const billingEnv = defineEnv({
  DEF9_BILLING_STRIPE_SECRET_KEY: secretKeySchema
    .optional()
    .meta({ secret: true })
    .describe(
      "Stripe secret key, or a restricted one. A test key takes test payments only. Without it, everyone stays on the free plan and nobody can pay."
    ),
  DEF9_BILLING_STRIPE_WEBHOOK_SECRET: webhookSecretSchema
    .optional()
    .meta({ secret: true })
    .describe(
      "Signing secret of the Stripe webhook endpoint. Without it, Def9 asks Stripe for changes once an hour instead of hearing about them at once."
    ),
  DEF9_BILLING_APP_URL: webAddressSchema
    .optional()
    .describe(
      "Where Stripe sends people back to, such as https://app.example.com. Live payments need it."
    ),
})
