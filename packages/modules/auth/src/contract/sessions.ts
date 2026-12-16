import { defineContract, error, mutation, query, successOutput } from "def9"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { Session, email, password } from "./schemas.ts"

export const sessions = defineContract({
  errors: {
    EMAIL_TAKEN: sharedErrors.EMAIL_TAKEN,
    WEAK_PASSWORD: sharedErrors.WEAK_PASSWORD,
    SIGN_UP_DISABLED: error({
      kind: "forbidden",
      message: "Sign-up is turned off for this app.",
    }),
    SETUP_REQUIRED: error({
      kind: "forbidden",
      message: "Create the first system admin before using accounts.",
    }),
    INVALID_CREDENTIALS: error({
      kind: "unauthenticated",
      message: "The email or password is incorrect.",
    }),
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    SESSIONS_DISABLED: error({
      kind: "forbidden",
      message: "Cookie sessions are turned off for this app.",
    }),
  },
  operations: {
    signUp: mutation({
      path: "/sign-up",
      auth: "public",
      rateLimit: { max: 20, window: "1h", by: "ip" },
      label: "Sign Up",
      description:
        "Creates an account with a password. With session() installed it also starts a cookie session.",
      input: z.object({
        email,
        password,
        name: z.string().trim().min(1).max(100).optional(),
      }),
      output: Session,
      errors: [
        "EMAIL_TAKEN",
        "WEAK_PASSWORD",
        "SIGN_UP_DISABLED",
        "SETUP_REQUIRED",
      ],
    }),
    signIn: mutation({
      path: "/sign-in",
      auth: "public",
      label: "Sign In",
      description:
        "Checks an email and password and starts a cookie session. Needs session().",
      input: z.object({ email, password }),
      output: Session,
      errors: [
        "INVALID_CREDENTIALS",
        "SESSIONS_DISABLED",
        "SETUP_REQUIRED",
        "RATE_LIMITED",
      ],
    }),
    getSession: query({
      path: "/session",
      label: "Get Session",
      description:
        "The signed-in user and their roles. An anonymous caller gets 401 UNAUTHENTICATED.",
      input: z.object({}),
      output: Session,
      errors: ["SIGN_IN_REQUIRED"],
    }),
    signOut: mutation({
      path: "/sign-out",
      label: "Sign Out",
      description: "Ends the current cookie session.",
      input: z.object({}),
      output: successOutput,
      errors: ["SIGN_IN_REQUIRED"],
    }),
  },
})
