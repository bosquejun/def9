import {
  defineContract,
  defineEntity,
  error,
  mutation,
  query,
  successOutput,
} from "def9"
import { z } from "zod"

export const User = defineEntity({
  schema: {
    email: z.email(),
    name: z.string().min(1).optional(),
  },
  idPrefix: "usr",
})

export const Session = z.object({
  user: User,
  roles: z.array(z.string().min(1)),
})

const email = z
  .email()
  .max(254)
  .transform((value) => value.toLowerCase())
  .describe("Email address. Def9 compares it case-insensitively.")
const password = z.string().min(1).max(128).describe("Account password.")

export const ApiToken = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
})

export const contract = defineContract({
  api: { baseSegment: "auth" },
  entity: User,
  errors: {
    EMAIL_TAKEN: error({
      kind: "conflict",
      message: "An account with this email already exists.",
    }),
    WEAK_PASSWORD: error({
      kind: "bad_request",
      message: "The password is too short.",
      details: z.object({ minLength: z.int() }),
    }),
    SIGN_UP_DISABLED: error({
      kind: "forbidden",
      message: "Sign-up is turned off for this app.",
    }),
    INVALID_CREDENTIALS: error({
      kind: "unauthenticated",
      message: "The email or password is incorrect.",
    }),
    SESSIONS_DISABLED: error({
      kind: "forbidden",
      message: "Cookie sessions are turned off for this app.",
    }),
    TOKENS_DISABLED: error({
      kind: "forbidden",
      message: "API tokens are turned off for this app.",
    }),
    TOKEN_TTL_TOO_LONG: error({
      kind: "bad_request",
      message: "The token lifetime is longer than this app allows.",
      details: z.object({ maxDays: z.int() }),
    }),
    TOKEN_NOT_FOUND: error({
      kind: "not_found",
      message: "No API token with this ID.",
    }),
  },
  operations: {
    getSession: query({
      path: "/session",
      label: "Get Session",
      description:
        "The signed-in user and their roles. An anonymous caller gets 401 UNAUTHENTICATED.",
      input: z.object({}),
      output: Session,
    }),
    signUp: mutation({
      path: "/sign-up",
      auth: "public",
      label: "Sign Up",
      description:
        "Creates an account with a password. With session() installed it also starts a cookie session.",
      input: z.object({
        email,
        password,
        name: z.string().trim().min(1).max(100).optional(),
      }),
      output: Session,
      errors: ["EMAIL_TAKEN", "WEAK_PASSWORD", "SIGN_UP_DISABLED"],
    }),
    signIn: mutation({
      path: "/sign-in",
      auth: "public",
      label: "Sign In",
      description:
        "Checks an email and password and starts a cookie session. Needs session().",
      input: z.object({ email, password }),
      output: Session,
      errors: ["INVALID_CREDENTIALS", "SESSIONS_DISABLED"],
    }),
    signOut: mutation({
      path: "/sign-out",
      label: "Sign Out",
      description: "Ends the current cookie session.",
      input: z.object({}),
      output: successOutput,
    }),
    createToken: mutation({
      path: "/tokens",
      label: "Create API Token",
      description:
        "Creates an API token for the signed-in user, sent as Authorization: Bearer. The token is shown once and expires. Needs bearer().",
      input: z.object({
        name: z.string().trim().min(1).max(100),
        expiresInDays: z
          .int()
          .min(1)
          .optional()
          .describe(
            "Days until the token expires, up to the app's limit. Defaults to that limit."
          ),
      }),
      output: ApiToken.extend({ token: z.string().min(1) }),
      errors: ["TOKENS_DISABLED", "TOKEN_TTL_TOO_LONG"],
    }),
    revokeToken: mutation({
      path: "/tokens/revoke",
      label: "Revoke API Token",
      description: "Deletes one of the signed-in user's bearer tokens.",
      input: z.object({ id: z.string().min(1) }),
      output: successOutput,
      errors: ["TOKEN_NOT_FOUND"],
    }),
  },
})
