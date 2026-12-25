import { id as idSchema, type AuthUser } from "@def9/core"
import { defineService } from "@def9/core/server"

import { Session } from "../../contract.ts"
import auth from "../../index.ts"
import { findStrategy } from "../../strategies.ts"
import { usersService } from "../users/service.ts"
import { daysFromNow, isExpired } from "../expiry.ts"
import { sessionsModel } from "../models.ts"
import { createSessionToken, hashToken } from "../secrets.ts"

/** Where a request came from, recorded when it starts a session. */
export type Client = { ip?: string; userAgent?: string }

/** Who made a request, and the token in their browser's cookie. */
export type Caller = { authUser: AuthUser | null; token: string | undefined }

const sessionId = idSchema("ses")

/** How long a sign-in counts as recent, for changing how someone signs in. */
const recentMinutes = 15

/** How stale lastSeenAt may get before a request updates it. */
const lastSeenStepMs = 5 * 60_000

/** Starts, resolves, lists, and ends cookie sessions. */
export const sessionsService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, use, appError }) => {
    const sessions = model(sessionsModel)
    const users = use(usersService)
    const strategy = findStrategy(options.strategies, "session")

    async function findByToken(token: string) {
      const [row] = await sessions.findMany({
        select: ["id", "userId", "expiresAt", "lastSeenAt"],
        where: ["tokenHash", hashToken(token)],
        limit: 1,
      })
      return row
    }

    return {
      /** Refuses when the app didn't install session(). */
      requireEnabled() {
        if (strategy) return
        throw appError(
          "SESSIONS_DISABLED",
          "Cookie sessions are turned off for this app. Use an API key or Basic credentials."
        )
      },

      /** Shapes the session that getSession and every sign-in return. */
      describe(authUser: AuthUser) {
        return Session.parse({ user: authUser, roles: authUser.roles ?? [] })
      },

      /** Starts a cookie session, or returns undefined when session() isn't installed. */
      async start(userId: string, client: Client = {}) {
        if (!strategy) return undefined
        const { token, tokenHash } = createSessionToken()
        const expiresAt = daysFromNow(strategy.ttlDays)
        await sessions.create({
          tokenHash,
          userId,
          ip: client.ip ?? null,
          userAgent: client.userAgent ?? null,
          lastSeenAt: new Date().toISOString(),
          expiresAt,
        })
        return { token, expiresAt }
      },

      /** Resolves an unexpired session by the digest of its token. */
      async findUser(tokenHash: string) {
        const [session] = await sessions.findMany({
          select: ["id", "userId", "expiresAt", "lastSeenAt"],
          where: ["tokenHash", tokenHash],
          limit: 1,
        })
        if (!session) return null
        if (isExpired(session.expiresAt)) {
          await sessions.delete(session.id)
          return null
        }
        const now = Date.now()
        // Written at most every few minutes, so most requests only read.
        if (now - Date.parse(session.lastSeenAt) > lastSeenStepMs) {
          await sessions.update(session.id, {
            lastSeenAt: new Date(now).toISOString(),
          })
        }
        return users.findAuthUser(session.userId)
      },

      /**
       * Refuses unless the caller signed in on this session minutes ago. A
       * session that someone else got hold of can't add a way to sign in, which
       * would outlast it.
       */
      async requireRecent({ authUser, token }: Caller, extraMinutes = 0) {
        const [session] = token
          ? await sessions.findMany({
              select: ["userId", "createdAt"],
              where: ["tokenHash", hashToken(token)],
              limit: 1,
            })
          : []
        const oldest = Date.now() - (recentMinutes + extraMinutes) * 60_000
        if (
          !token ||
          !authUser ||
          session?.userId !== authUser.id ||
          !(Date.parse(session.createdAt) > oldest)
        ) {
          throw appError(
            "RECENT_SIGN_IN_REQUIRED",
            `Sign in again first. This takes a sign-in from the last ${recentMinutes} minutes.`
          )
        }
        return { authUser, token }
      },

      /** The user's unexpired sessions, most recently used first. */
      async list(userId: string, currentToken: string | undefined) {
        const current = currentToken && (await findByToken(currentToken))
        const data = await sessions.findMany({
          select: [
            "id",
            "ip",
            "userAgent",
            "lastSeenAt",
            "createdAt",
            "expiresAt",
          ],
          where: ["userId", userId],
          orderBy: [["lastSeenAt", "desc"]],
        })
        return data
          .filter(({ expiresAt }) => !isExpired(expiresAt))
          .map((session) => ({
            ...session,
            current: current ? current.id === session.id : false,
          }))
      },

      /**
       * Ends one of the user's sessions by its ID, and says whether it was
       * the one the token belongs to.
       */
      async revoke(userId: string, id: string, currentToken?: string) {
        const parsed = sessionId.safeParse(id)
        const found =
          parsed.success &&
          (await sessions.findById(parsed.data, {
            select: ["userId", "tokenHash"],
          }))
        // Another user's session looks the same as a missing one.
        if (!found || found.userId !== userId) {
          throw appError(
            "SESSION_NOT_FOUND",
            "You have no session with this ID."
          )
        }
        await sessions.delete(id)
        return {
          id,
          wasCurrent:
            currentToken !== undefined &&
            hashToken(currentToken) === found.tokenHash,
        }
      },

      /** Ends the session a cookie token belongs to. */
      async end(token: string | undefined) {
        if (!token) return
        const session = await findByToken(token)
        if (session) await sessions.delete(session.id)
      },

      /** Ends a user's sessions, except the one a cookie token belongs to, and counts them. */
      async endAll(userId: string, keepToken?: string) {
        const kept = keepToken === undefined ? undefined : hashToken(keepToken)
        const data = await sessions.findMany({
          select: ["id", "tokenHash"],
          where: ["userId", userId],
        })
        let ended = 0
        for (const { id, tokenHash } of data) {
          if (tokenHash === kept) continue
          await sessions.delete(id)
          ended += 1
        }
        return ended
      },
    }
  },
})
