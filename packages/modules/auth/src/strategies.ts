import type { AuthUser } from "@def9/core"
import { z } from "zod"

import { Session } from "./contract.ts"
import { authEnv } from "./env.ts"

type Awaitable<Value> = Value | Promise<Value>

function callback<Callback>() {
  return z.custom<Callback>((value) => typeof value === "function")
}

export const storedSessionSchema = Session.extend({
  expiresAt: z.iso.datetime(),
})
type StoredSession = z.input<typeof storedSessionSchema>

const sessionStrategySchema = z
  .strictObject({
    kind: z.literal("session"),
    ttlDays: z
      .int()
      .min(1)
      .max(400)
      .default(() => authEnv.values().DEF9_AUTH_SESSION_TTL_DAYS ?? 30)
      .describe(
        "Days a cookie session lasts after sign-in. Defaults to DEF9_AUTH_SESSION_TTL_DAYS, else 30."
      ),
    findSession: callback<
      (tokenHash: string) => Awaitable<StoredSession | null>
    >()
      .optional()
      .describe(
        "Looks up a session by the SHA-256 hex digest of its cookie token. Defaults to the module's sessions table."
      ),
  })
  .describe("Opaque cookie sessions started by signIn and signUp.")

const bearerStrategySchema = z
  .strictObject({
    kind: z.literal("bearer"),
    ttlDays: z
      .int()
      .min(1)
      .max(400)
      .default(() => authEnv.values().DEF9_AUTH_API_KEY_TTL_DAYS ?? 90)
      .describe(
        "Longest lifetime of an API key, in days, and the default for new ones. Defaults to DEF9_AUTH_API_KEY_TTL_DAYS, else 90."
      ),
    verify: callback<(token: string) => Awaitable<AuthUser | null>>()
      .optional()
      .describe(
        'Resolves the caller for an Authorization: Bearer token. Return principal: "service" for a program rather than a person. Defaults to the API keys createApiKey issues.'
      ),
  })
  .describe(
    "API keys in the Authorization: Bearer header. They are opaque keys createApiKey issues, not JWTs; pass verify to accept other tokens."
  )

const basicStrategySchema = z
  .strictObject({
    kind: z.literal("basic"),
    verify: callback<
      (username: string, password: string) => Awaitable<AuthUser | null>
    >()
      .optional()
      .describe(
        "Resolves the caller for Authorization: Basic credentials. Defaults to the email and password of a module user."
      ),
  })
  .describe("HTTP Basic credentials, checked on every request.")

export const strategySchema = z.discriminatedUnion("kind", [
  sessionStrategySchema,
  bearerStrategySchema,
  basicStrategySchema,
])

export type AuthStrategy = z.infer<typeof strategySchema>

/** Picks the installed strategy of one kind. */
export function findStrategy<const Kind extends AuthStrategy["kind"]>(
  strategies: readonly AuthStrategy[],
  kind: Kind
) {
  return strategies.find(
    (strategy): strategy is Extract<AuthStrategy, { kind: Kind }> =>
      strategy.kind === kind
  )
}

/** Cookie sessions. With no options they live in the module's sessions table. */
export function session(
  options: Omit<z.input<typeof sessionStrategySchema>, "kind"> = {}
) {
  return sessionStrategySchema.parse({ ...options, kind: "session" })
}

/** API keys sent as bearer credentials. With no options they are keys the module issues. */
export function bearer(
  options: Omit<z.input<typeof bearerStrategySchema>, "kind"> = {}
) {
  return bearerStrategySchema.parse({ ...options, kind: "bearer" })
}

/** HTTP Basic credentials. With no options they are a module user's email and password. */
export function basic(
  options: Omit<z.input<typeof basicStrategySchema>, "kind"> = {}
) {
  return basicStrategySchema.parse({ ...options, kind: "basic" })
}
