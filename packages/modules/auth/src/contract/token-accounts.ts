import { defineContract, mutation } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { identities, SignInMethods } from "./identities.ts"
import { invite, Session } from "./schemas.ts"

const token = z
  .string()
  .min(1)
  .max(16_000)
  .describe("A current token from the service that signs people in.")

const {
  PROVIDER_NOT_FOUND,
  PROVIDER_UNAVAILABLE,
  EMAIL_NOT_VERIFIED,
  IDENTITY_TAKEN,
} = identities.errors

/** Accounts of people whom another service signs in, such as Clerk. */
export const tokenAccounts = defineContract({
  errors: {
    PROVIDER_NOT_FOUND,
    PROVIDER_UNAVAILABLE,
    EMAIL_NOT_VERIFIED,
    IDENTITY_TAKEN,
    INVALID_TOKEN: sharedErrors.INVALID_TOKEN,
    EMAIL_TAKEN: sharedErrors.EMAIL_TAKEN,
    SIGN_UP_DISABLED: sharedErrors.SIGN_UP_DISABLED,
    SETUP_REQUIRED: sharedErrors.SETUP_REQUIRED,
    RECENT_SIGN_IN_REQUIRED: sharedErrors.RECENT_SIGN_IN_REQUIRED,
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    USER_NOT_FOUND: sharedErrors.USER_NOT_FOUND,
  },
  operations: {
    openTokenAccount: mutation({
      path: "/token-account",
      auth: "public",
      rateLimit: { max: 60, window: "15m", by: "ip" },
      label: "Open Token Account",
      description:
        "Finds or creates the account of someone who signed in with another service, such as Clerk, and says why when it can't. Any request with their token does the same without a reason, so this is for showing one, or for passing an invite. It starts no session.",
      input: z.object({ token, invite }),
      output: Session,
      errors: [
        "INVALID_TOKEN",
        "PROVIDER_NOT_FOUND",
        "PROVIDER_UNAVAILABLE",
        "EMAIL_NOT_VERIFIED",
        "EMAIL_TAKEN",
        "SIGN_UP_DISABLED",
        "SETUP_REQUIRED",
      ],
    }),
    connectTokenAccount: mutation({
      path: "/token-account/connect",
      label: "Connect Token Account",
      description:
        "Lets the signed-in user also use this account through another service, such as Clerk. They must have signed in here within the last 15 minutes, with a cookie session.",
      input: z.object({ token }),
      output: SignInMethods,
      errors: [
        "INVALID_TOKEN",
        "PROVIDER_NOT_FOUND",
        "PROVIDER_UNAVAILABLE",
        "IDENTITY_TAKEN",
        "RECENT_SIGN_IN_REQUIRED",
        "SIGN_IN_REQUIRED",
        "USER_NOT_FOUND",
      ],
    }),
  },
})
