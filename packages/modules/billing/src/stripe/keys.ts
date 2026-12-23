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

export const isLiveKey = (key: string) => key.includes("_live_")
