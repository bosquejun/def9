import { z } from "zod"

import { operationRateLimitSchema } from "../rate-limit/rules.ts"
import { rateLimitProviderSchema } from "../rate-limit/store.ts"
import { originSchema } from "./origins.ts"

export const securitySchema = z
  .strictObject({
    allowedOrigins: z
      .array(originSchema)
      .readonly()
      .optional()
      .describe(
        "Other origins whose pages may send writes, such as https://admin.example.com. Pages on the app's own origin always may. Set cors as well to let browsers call the app from them directly."
      ),
    cors: z
      .boolean()
      .optional()
      .describe(
        "Lets pages on allowedOrigins call the app directly and read its answers, with cookies. Off by default."
      ),
    rateLimit: z
      .union([
        z.literal(false),
        z.strictObject({
          store: rateLimitProviderSchema
            .optional()
            .describe(
              "Where rate limit counters live. Defaults to memoryRateLimit(), which counts in this process."
            ),
          default: operationRateLimitSchema
            .optional()
            .describe(
              "Limit for every operation that doesn't have its own. Each operation is counted separately. Off unless set."
            ),
          operations: z
            .record(
              z.string(),
              z.union([z.literal(false), operationRateLimitSchema])
            )
            .optional()
            .describe(
              "Limits to set, replace, or turn off with false, by full operation name such as auth.signUp. They win over the contract and the default."
            ),
        }),
      ])
      .optional()
      .describe(
        "Rate limits, which are on by default. Set false to turn all of them off."
      ),
  })
  .superRefine(({ cors, allowedOrigins }, context) => {
    if (!cors || allowedOrigins?.length) return
    context.addIssue({
      code: "custom",
      path: ["cors"],
      message:
        "cors needs the origins to allow. Name them in security.allowedOrigins, such as https://app.example.com.",
    })
  })
  .describe("App-wide security settings. Every protection is on by default.")
