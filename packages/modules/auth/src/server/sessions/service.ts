import type { AuthUser } from "def9"
import { defineService } from "def9/server"

import { Session } from "../../contract.ts"
import auth from "../../index.ts"
import { findStrategy } from "../../strategies.ts"
import { usersService } from "../users/service.ts"
import { daysFromNow, isExpired } from "../expiry.ts"
import { sessionsModel } from "../models.ts"
import { createSessionToken, hashToken } from "../secrets.ts"

/** Starts, resolves, and ends cookie sessions. */
export const sessionsService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, use }) => {
    const sessions = model(sessionsModel)
    const users = use(usersService)
    const strategy = findStrategy(options.strategies, "session")

    return {
      /** Whether the app installed session(). */
      enabled: strategy !== undefined,

      /** Shapes the session that getSession and every sign-in return. */
      describe(authUser: AuthUser) {
        return Session.parse({ user: authUser, roles: authUser.roles ?? [] })
      },

      /** Starts a cookie session, or returns undefined when session() isn't installed. */
      async start(userId: string) {
        if (!strategy) return undefined
        const { token, tokenHash } = createSessionToken()
        const expiresAt = daysFromNow(strategy.ttlDays)
        await sessions.create({ id: tokenHash, userId, expiresAt })
        return { token, expiresAt }
      },

      /** Resolves an unexpired session by the digest of its token. */
      async findUser(tokenHash: string) {
        const session = await sessions.findById(tokenHash, {
          select: ["userId", "expiresAt"],
        })
        if (!session) return null
        if (isExpired(session.expiresAt)) {
          await sessions.delete(tokenHash)
          return null
        }
        return users.findAuthUser(session.userId)
      },

      /** Ends the session a cookie token belongs to. */
      async end(token: string | undefined) {
        if (token) await sessions.delete(hashToken(token))
      },

      /** Ends a user's sessions, except the one a cookie token belongs to. */
      async endAll(userId: string, keepToken?: string) {
        const kept = keepToken === undefined ? undefined : hashToken(keepToken)
        const rows = await sessions.findMany({
          select: ["id"],
          where: ["userId", userId],
        })
        for (const { id } of rows) {
          if (id !== kept) await sessions.delete(id)
        }
      },
    }
  },
})
