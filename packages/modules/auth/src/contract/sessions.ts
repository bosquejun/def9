import {
  defineContract,
  error,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { Session, email, invite, password, recordId } from "./schemas.ts"

/** One of the signed-in user's cookie sessions, such as a browser on a device. */
export const SignedInSession = z.object({
  id: z.string().min(1),
  current: z
    .boolean()
    .describe("Whether this is the session the request was made with."),
  ip: z.string().nullable().describe("Where the session was started."),
  userAgent: z
    .string()
    .nullable()
    .describe("The browser the session was started in."),
  lastSeenAt: z.iso
    .datetime()
    .describe("When the session was last used, to within a few minutes."),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
})

export const sessions = defineContract({
  errors: {
    EMAIL_TAKEN: sharedErrors.EMAIL_TAKEN,
    WEAK_PASSWORD: sharedErrors.WEAK_PASSWORD,
    SIGN_UP_DISABLED: sharedErrors.SIGN_UP_DISABLED,
    SETUP_REQUIRED: sharedErrors.SETUP_REQUIRED,
    INVALID_CREDENTIALS: error({
      kind: "unauthenticated",
      message: "The email or password is incorrect.",
    }),
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    SESSION_NOT_FOUND: error({
      kind: "not_found",
      message: "You have no session with this ID.",
    }),
    SESSIONS_DISABLED: sharedErrors.SESSIONS_DISABLED,
  },
  operations: {
    getSignUp: query({
      path: "/sign-up",
      auth: "public",
      label: "Get Sign-Up",
      description:
        "Says whether people can create their own account, so a sign-in page knows whether to offer it.",
      input: z.object({}),
      output: z.object({
        open: z
          .boolean()
          .describe(
            "Whether signUp accepts anyone. It doesn't before the app has its first system admin. When it's turned off, someone with an open invite can still sign up."
          ),
      }),
    }),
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
        name: z
          .string()
          .trim()
          .min(1, "Enter your name")
          .max(100, "Use at most 100 characters")
          .optional(),
        invite,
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
    listSessions: query({
      path: "/sessions",
      label: "List Sessions",
      description:
        "Your own cookie sessions that haven't expired, most recently used first.",
      input: z.object({}),
      output: z.array(SignedInSession),
      errors: ["SIGN_IN_REQUIRED"],
    }),
    revokeSession: mutation({
      path: "/sessions/{id}",
      method: "DELETE",
      label: "Revoke Session",
      description:
        "Ends one of your own sessions, which is signed out at once. Ending the current one signs you out here too.",
      input: z.object({ id: recordId }),
      output: z.object({ id: z.string() }),
      errors: ["SESSION_NOT_FOUND", "SIGN_IN_REQUIRED"],
    }),
    revokeOtherSessions: mutation({
      path: "/sessions/revoke-others",
      label: "Revoke Other Sessions",
      description:
        "Ends every session of yours except the one the request was made with.",
      input: z.object({}),
      output: z.object({
        revoked: z.int().describe("How many sessions were ended."),
      }),
      errors: ["SIGN_IN_REQUIRED"],
    }),
  },
})
