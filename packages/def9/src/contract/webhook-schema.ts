import { z } from "zod"

/** What makes an operation a webhook. The builder is in webhook.ts. */
export const webhookSchema = z
  .strictObject({
    headers: z
      .tuple([z.string()], z.string())
      .readonly()
      .refine(
        (names) =>
          names.every((name) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)),
        "Expected header names in lowercase, such as stripe-signature"
      )
      .describe(
        "Request headers the handler needs to check who sent the request, such as its signature. In lowercase."
      ),
  })
  .describe(
    "Set by webhook(). A transport passes the exact text of the body, and these headers."
  )
