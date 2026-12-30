import { defineModule, rateLimitSchema } from "@def9/core"
import type { AuthProvider, PermissionScope } from "@def9/core/adapters"
import { z } from "zod"

import { contract } from "./contract.ts"
import { authEnv } from "./env.ts"
import { pepperSchema } from "./pepper.ts"
import { signInProviderSchema } from "./sign-in-providers/provider.ts"
import { findStrategy, session, strategySchema } from "./strategies.ts"

export { authEnv } from "./env.ts"
export { clerk } from "./sign-in-providers/clerk.ts"
export { github } from "./sign-in-providers/github.ts"
export { google } from "./sign-in-providers/google.ts"
export { jwt } from "./sign-in-providers/jwt.ts"
export { basic, bearer, session, type AuthStrategy } from "./strategies.ts"

const authOptionsSchema = z
  .strictObject({
    strategies: z
      .array(strategySchema)
      .min(1)
      .refine(
        (strategies) =>
          new Set(strategies.map(({ kind }) => kind)).size ===
          strategies.length,
        "List each strategy kind once"
      )
      .default(() => [session()])
      .describe(
        "How callers authenticate, tried in order: session(), bearer(), basic(). Defaults to cookie sessions."
      ),
    signInWith: z
      .array(signInProviderSchema)
      .refine(
        (providers) =>
          new Set(providers.map(({ id }) => id)).size === providers.length,
        "List each provider once, with an ID of its own"
      )
      .refine(
        (providers) => providers.filter(({ tokens }) => tokens).length <= 1,
        "List only one of clerk() and jwt(), since a request's token doesn't say which it's for"
      )
      .default([])
      .describe(
        "Accounts elsewhere that people can sign in with: google(), github(), clerk(), or jwt() for another service that issues JWTs. Their buttons need session(). Defaults to none."
      ),
    hasPermission: z
      .custom<
        (
          userId: string,
          permission: `${string}:${string}`,
          scope?: PermissionScope
        ) => boolean | Promise<boolean>
      >((value) => typeof value === "function")
      .optional()
      .describe(
        "Checks a qualified permission such as report:read for a user ID, in place of the module's roles. Inside a tenant, scope names it and the roles the user holds there, and only those should count. Setting it also turns off first-admin setup."
      ),
    provider: z
      .custom<AuthProvider>(
        (value) => typeof value === "object" && value !== null
      )
      .optional()
      .describe(
        "Replaces the module's provider entirely, ignoring strategies and hasPermission."
      ),
    setupToken: z
      .string()
      .min(32)
      .optional()
      .describe(
        "Token completeSetup expects when creating the first system admin. Defaults to DEF9_AUTH_SETUP_TOKEN, else a generated token that Def9 logs."
      ),
    pepper: pepperSchema.optional(),
    signUp: z
      .boolean()
      .default(() => authEnv.values().DEF9_AUTH_ALLOW_SIGN_UP ?? true)
      .describe(
        "Whether visitors can create an account, with a password or through signInWith. clerk() and jwt() have a signUp of their own. Defaults to DEF9_AUTH_ALLOW_SIGN_UP, else true."
      ),
    passwords: z
      .strictObject({
        minLength: z
          .int()
          .min(8)
          .max(128)
          .default(() => authEnv.values().DEF9_AUTH_PASSWORD_MIN_LENGTH ?? 10)
          .describe(
            "Shortest password signUp accepts. Defaults to DEF9_AUTH_PASSWORD_MIN_LENGTH, else 10."
          ),
      })
      .prefault({})
      .describe("Rules for account passwords, whichever strategy uses them."),
    signInLimits: z
      .strictObject({
        emailAndIp: rateLimitSchema
          .default({ max: 10, window: "15m" })
          .describe(
            "Wrong passwords for one email from one IP address. Defaults to 10 in 15 minutes."
          ),
        ip: rateLimitSchema
          .default({ max: 50, window: "15m" })
          .describe(
            "Wrong passwords from one IP address, for any email. Defaults to 50 in 15 minutes."
          ),
        email: rateLimitSchema
          .default({ max: 100, window: "1h" })
          .describe(
            "Wrong passwords for one email, from any IP address. Keep it high, since reaching it locks the owner out too. Defaults to 100 an hour."
          ),
      })
      .prefault({})
      .describe(
        "How many wrong passwords signIn and basic() accept before refusing with 429 RATE_LIMITED. Only failures count."
      ),
  })
  .refine(
    ({ signInWith, strategies }) =>
      signInWith.every(({ tokens }) => tokens) ||
      findStrategy(strategies, "session"),
    {
      path: ["signInWith"],
      message: "Add session() to strategies, which keeps people signed in",
    }
  )
  .describe("Options for installing the auth module.")

export type AuthOptions = z.output<typeof authOptionsSchema>

/**
 * The auth module. `auth()` signs users in with cookie sessions stored in its
 * own tables; `auth({ strategies: [session(), bearer(), basic()] })` adds more.
 * The installed module supplies the app's auth provider.
 */
const auth = defineModule({
  id: "auth",
  contract,
  options: authOptionsSchema,
  env: authEnv,
  server: () => import("./server/handlers.ts"),
  admin: () => import("./admin/index.ts"),
  authProvider: () => import("./server/provider.ts"),
  migrations: () => import("./server/migrations.ts"),
})

export default auth
