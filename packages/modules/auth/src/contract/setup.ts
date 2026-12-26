import { defineContract, error, mutation, query } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { Session, email, password } from "./schemas.ts"

export const setup = defineContract({
  errors: {
    INVALID_TOKEN: sharedErrors.INVALID_TOKEN,
    SETUP_DONE: error({
      kind: "not_found",
      message: "This app already has a system admin.",
    }),
    EMAIL_TAKEN: sharedErrors.EMAIL_TAKEN,
    WEAK_PASSWORD: sharedErrors.WEAK_PASSWORD,
  },
  operations: {
    getSetup: query({
      path: "/setup",
      auth: "public",
      label: "Get Setup",
      description:
        "Says whether the app still needs its first system admin. Nobody can sign up or in until then.",
      input: z.object({}),
      output: z.object({
        needed: z
          .boolean()
          .describe("Whether completeSetup has yet to create the admin."),
      }),
    }),
    completeSetup: mutation({
      path: "/setup",
      auth: "public",
      rateLimit: { max: 10, window: "15m", by: "ip" },
      label: "Complete Setup",
      description:
        "Creates the first system admin with the setup token from the server log or DEF9_AUTH_SETUP_TOKEN, and signs them in. An existing account is promoted when its password matches.",
      input: z.object({
        token: z.string().min(1, "Enter the setup token").max(512),
        email,
        password,
        name: z.string().trim().min(1).max(100).optional(),
      }),
      output: Session,
      errors: ["INVALID_TOKEN", "SETUP_DONE", "EMAIL_TAKEN", "WEAK_PASSWORD"],
    }),
  },
})
