import { z } from "zod"

const pepperIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,32}$/)
  .describe("Short ID stored with each hash, such as 2026-12.")
const pepperSecretSchema = z
  .string()
  .min(32)
  .describe(
    "At least 32 characters of random data, such as `openssl rand -base64 32`."
  )

export const pepperSchema = z
  .strictObject({
    id: pepperIdSchema,
    secret: pepperSecretSchema,
    previous: z
      .record(pepperIdSchema, pepperSecretSchema)
      .optional()
      .describe(
        "Earlier peppers by ID, kept so older hashes still verify. Each is replaced with the current one at the user's next sign-in."
      ),
  })
  .describe(
    "Server-side secret mixed into password hashes. Defaults to DEF9_AUTH_PEPPER, with DEF9_AUTH_PEPPER_ID as its ID (default 1)."
  )

export type Pepper = z.output<typeof pepperSchema>
