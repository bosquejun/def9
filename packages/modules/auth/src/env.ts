import { defineEnv, envBoolean, envInt } from "@def9/core"
import { z } from "zod"

import { pepperSchema } from "./pepper.ts"

/**
 * Environment variables the auth module reads. Values set in `auth({ ... })`
 * win over them. They live on the module, never in the public contract.
 */
export const authEnv = defineEnv({
  DEF9_AUTH_SETUP_TOKEN: z
    .string()
    .min(32)
    .optional()
    .meta({ secret: true })
    .describe(
      "Setup token that creates the first system admin, at least 32 characters. Without it, Def9 generates one and logs it."
    ),
  DEF9_AUTH_ALLOW_SIGN_UP: envBoolean
    .optional()
    .describe("Whether signUp creates accounts. Defaults to true."),
  DEF9_AUTH_SESSION_TTL_DAYS: envInt({ min: 1, max: 400 })
    .optional()
    .describe(
      "Days a cookie session lasts after sign-in, for session(). Defaults to 30."
    ),
  DEF9_AUTH_API_KEY_TTL_DAYS: envInt({ min: 1, max: 400 })
    .optional()
    .describe("Longest API key lifetime, in days. Defaults to 90."),
  DEF9_AUTH_PASSWORD_MIN_LENGTH: envInt({ min: 8, max: 128 })
    .optional()
    .describe("Shortest password signUp accepts. Defaults to 10."),
  DEF9_AUTH_PEPPER: pepperSchema.shape.secret
    .optional()
    .meta({ secret: true })
    .describe(
      "Secret mixed into password hashes, at least 32 characters. Optional."
    ),
  DEF9_AUTH_PEPPER_ID: pepperSchema.shape.id
    .optional()
    .describe(
      "ID stored with hashes that use DEF9_AUTH_PEPPER. Defaults to 1."
    ),
})
