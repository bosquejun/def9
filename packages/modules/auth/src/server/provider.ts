import type { AuthCredentials, AuthProvider } from "@def9/core/adapters"
import { readSessionToken } from "@def9/core/adapters"
import { defineAuthProvider } from "@def9/core/server"
import { z } from "zod"

import auth, { type AuthStrategy } from "../index.ts"
import { storedSessionSchema } from "../strategies.ts"
import { isExpired } from "./expiry.ts"
import { signInProvidersService } from "./identities/providers.ts"
import { passwordsService } from "./passwords/service.ts"
import { rolesService } from "./roles/service.ts"
import { apiKeyPrefix, hashToken } from "./secrets.ts"
import { sessionsService } from "./sessions/service.ts"
import { setupService } from "./setup/service.ts"
import { apiKeysService } from "./api-keys/service.ts"
import { tokenAccountsService } from "./token-accounts/service.ts"

type Resolve = AuthProvider["resolve"]
/** The services behind the strategies' default lookups. */
type Lookups = {
  passwords: ReturnType<typeof passwordsService.setup>
  sessions: ReturnType<typeof sessionsService.setup>
  apiKeys: ReturnType<typeof apiKeysService.setup>
  tokenAccounts: ReturnType<typeof tokenAccountsService.setup>
}

/** Splits an Authorization header into its scheme and credentials. */
function authorization(credentials: AuthCredentials, scheme: string) {
  const header = credentials.authorization?.trim()
  const space = header?.indexOf(" ") ?? -1
  if (!header || space < 0) return undefined
  if (header.slice(0, space).toLowerCase() !== scheme) return undefined
  return header.slice(space + 1).trim() || undefined
}

/** Reads a cookie by name, unless the browser sent several that claim to be it. */
function cookieValue(credentials: AuthCredentials, name: string) {
  const values = (credentials.cookie ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${name}=`))
  return values.length === 1
    ? values[0].slice(name.length + 1) || undefined
    : undefined
}

const basicCredentials = z
  .base64()
  .transform((value) => Buffer.from(value, "base64").toString("utf8"))
  .pipe(z.string().regex(/^[^:]+:.+$/s))

/** Lists the role every person has, for users that an app's own lookup returned. */
type ListRoles = ReturnType<typeof rolesService.setup>["withAuthenticated"]

function resolver(
  strategy: AuthStrategy,
  lookups: Lookups,
  listRoles: ListRoles
): Resolve {
  switch (strategy.kind) {
    case "session":
      return async (credentials) => {
        const token = readSessionToken(credentials.cookie, credentials.secure)
        if (!token) return null
        if (!strategy.findSession) {
          return lookups.sessions.findUser(hashToken(token))
        }
        const session = storedSessionSchema
          .nullable()
          .parse(await strategy.findSession(hashToken(token)))
        if (!session || isExpired(session.expiresAt)) {
          return null
        }
        return listRoles({ ...session.user, roles: session.roles })
      }
    case "bearer":
      return async (credentials) => {
        const token = authorization(credentials, "bearer")
        if (!token) return null
        if (strategy.verify) {
          const user = await strategy.verify(token)
          return user && listRoles(user)
        }
        if (!token.startsWith(apiKeyPrefix)) return null
        return lookups.apiKeys.findService(token)
      }
    case "basic":
      return async (credentials) => {
        const encoded = authorization(credentials, "basic")
        const decoded = basicCredentials.safeParse(encoded)
        if (!decoded.success) return null
        const split = decoded.data.indexOf(":")
        const username = decoded.data.slice(0, split)
        const password = decoded.data.slice(split + 1)
        if (!strategy.verify) {
          return lookups.passwords.check(username, password, credentials.ip)
        }
        const user = await strategy.verify(username, password)
        return user && listRoles(user)
      }
  }
}

/** Reads the token of someone a provider signed in, such as Clerk. */
function tokenResolver(
  { cookie }: { cookie?: string },
  { tokenAccounts }: Lookups
): Resolve {
  return async (credentials) => {
    const token =
      authorization(credentials, "bearer") ??
      (cookie && cookieValue(credentials, cookie))
    return token ? tokenAccounts.resolve(token) : null
  }
}

/** Tries the installed strategies in order and checks permissions against stored roles. */
const provider: ReturnType<typeof defineAuthProvider<typeof auth>> =
  defineAuthProvider(
    auth,
    async ({ admin, developToken, hasTenants, options, permissions, use }) => {
      const roles = use(rolesService)
      await roles.registerPermissions(permissions, hasTenants)
      await use(setupService).start(admin, developToken)
      use(signInProvidersService).reportMissing()
      if (options.provider) return options.provider
      const lookups = {
        passwords: use(passwordsService),
        sessions: use(sessionsService),
        apiKeys: use(apiKeysService),
        tokenAccounts: use(tokenAccountsService),
      }
      const resolvers = options.strategies.map((strategy) =>
        resolver(strategy, lookups, roles.withAuthenticated)
      )
      const tokens = options.signInWith.find(({ tokens }) => tokens)?.tokens
      // Last, so a session here counts before a token from elsewhere.
      if (tokens) resolvers.push(tokenResolver(tokens, lookups))
      return {
        async resolve(credentials) {
          for (const resolve of resolvers) {
            const user = await resolve(credentials)
            if (user) return user
          }
          return null
        },
        hasPermission: async (user, name, scope) => {
          // An organization's key can do nothing outside it.
          if (user.tenantAccess && !scope) return false
          return options.hasPermission
            ? (await options.hasPermission(user.id, name, scope)) === true
            : roles.hasPermission(user, name, scope)
        },
        canGrantRoles: (user, ids, scope) => roles.covers(user, ids, scope),
        // An app that answers checks itself has no use for stored roles.
        visitorsMay: async (name) =>
          !options.hasPermission && (await roles.visitorsMay(name)),
        accountExists: (userId) => roles.accountExists(userId),
      }
    }
  )

export default provider
