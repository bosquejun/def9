import type { AuthCredentials, AuthProvider } from "def9/adapters"
import { readSessionToken } from "def9/adapters"
import { defineAuthProvider } from "def9/server"
import { z } from "zod"

import auth, { type AuthStrategy } from "../index.ts"
import { storedSessionSchema } from "../strategies.ts"
import { accountsService } from "./services.ts"
import { bearerTokenPrefix, hashToken } from "./secrets.ts"

type Resolve = AuthProvider["resolve"]
type Accounts = ReturnType<typeof accountsService.setup>

/** Splits an Authorization header into its scheme and credentials. */
function authorization(credentials: AuthCredentials, scheme: string) {
  const header = credentials.authorization?.trim()
  const space = header?.indexOf(" ") ?? -1
  if (!header || space < 0) return undefined
  if (header.slice(0, space).toLowerCase() !== scheme) return undefined
  return header.slice(space + 1).trim() || undefined
}

const basicCredentials = z
  .base64()
  .transform((value) => Buffer.from(value, "base64").toString("utf8"))
  .pipe(z.string().regex(/^[^:]+:.+$/s))

function resolver(strategy: AuthStrategy, accounts: Accounts): Resolve {
  switch (strategy.kind) {
    case "session":
      return async (credentials) => {
        const token = readSessionToken(credentials.cookie, credentials.secure)
        if (!token) return null
        if (!strategy.findSession) {
          return accounts.findSessionUser(hashToken(token))
        }
        const session = storedSessionSchema
          .nullable()
          .parse(await strategy.findSession(hashToken(token)))
        if (!session || !(Date.parse(session.expiresAt) > Date.now())) {
          return null
        }
        return { ...session.user, roles: session.roles }
      }
    case "bearer":
      return async (credentials) => {
        const token = authorization(credentials, "bearer")
        if (!token) return null
        if (strategy.verify) return strategy.verify(token)
        if (!token.startsWith(bearerTokenPrefix)) return null
        return accounts.findTokenUser(token)
      }
    case "basic":
      return async (credentials) => {
        const encoded = authorization(credentials, "basic")
        const decoded = basicCredentials.safeParse(encoded)
        if (!decoded.success) return null
        const split = decoded.data.indexOf(":")
        const username = decoded.data.slice(0, split)
        const password = decoded.data.slice(split + 1)
        return strategy.verify
          ? strategy.verify(username, password)
          : accounts.checkPassword(username, password)
      }
  }
}

/** Tries the installed strategies in order and checks permissions through the app. */
const provider: ReturnType<typeof defineAuthProvider<typeof auth>> =
  defineAuthProvider(auth, ({ options, use }) => {
    if (options.provider) return options.provider
    const accounts = use(accountsService)
    const resolvers = options.strategies.map((strategy) =>
      resolver(strategy, accounts)
    )
    return {
      async resolve(credentials) {
        for (const resolve of resolvers) {
          const user = await resolve(credentials)
          if (user) return user
        }
        return null
      },
      hasPermission: async (user, name) =>
        (await options.hasPermission?.(user.id, name)) === true,
    }
  })

export default provider
