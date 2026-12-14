import type { AuthUser } from "def9"
import { defineService } from "def9/server"

import { Session } from "../contract.ts"
import auth from "../index.ts"
import { findStrategy } from "../strategies.ts"
import { sessionsModel, tokensModel, usersModel } from "./models.ts"
import { createPasswordHasher, pepperFromEnv } from "./passwords.ts"
import { createBearerToken, createSessionToken, hashToken } from "./secrets.ts"

const userFields = ["id", "email", "name", "createdAt", "updatedAt"] as const
const dayMs = 24 * 60 * 60 * 1000

type UserRow = {
  id: string
  email: string
  name: string | null
  createdAt: string
  updatedAt: string
}

/** The caller Def9 sees for a stored user. Roles arrive with the role store. */
function toAuthUser({ name, ...user }: UserRow): AuthUser {
  return { ...user, ...(name === null ? {} : { name }), roles: [] }
}

/** Reads and writes the module's users, sessions, and API tokens. */
export const accountsService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, appError }) => {
    const passwords = createPasswordHasher(options.pepper ?? pepperFromEnv())
    const users = model(usersModel)
    const sessions = model(sessionsModel)
    const tokens = model(tokensModel)
    const sessionStrategy = findStrategy(options.strategies, "session")
    const bearerStrategy = findStrategy(options.strategies, "bearer")
    const daysFromNow = (days: number) =>
      new Date(Date.now() + days * dayMs).toISOString()

    async function findUserByEmail(email: string) {
      const [user] = await users.findMany({
        select: [...userFields, "passwordHash"],
        where: ["email", email.toLowerCase()],
        limit: 1,
      })
      return user
    }

    /** Starts a cookie session, or returns undefined when session() isn't installed. */
    async function startSession(userId: string) {
      if (!sessionStrategy) return undefined
      const { token, tokenHash } = createSessionToken()
      const expiresAt = daysFromNow(sessionStrategy.ttlDays)
      await sessions.create({ id: tokenHash, userId, expiresAt })
      return { token, expiresAt }
    }

    /** Returns the user whose password matches, taking the same time either way. */
    async function checkPassword(email: string, password: string) {
      const user = await findUserByEmail(email)
      const { valid, rehash } = await passwords.verify(
        password,
        user?.passwordHash ?? null
      )
      if (!user || !valid) return null
      if (rehash) {
        // Moves the hash to the current pepper and cost after a correct password.
        await users.update(user.id, {
          passwordHash: await passwords.hash(password),
        })
      }
      const { passwordHash: _, ...row } = user
      return toAuthUser(row)
    }

    return {
      checkPassword,

      /** Shapes the session getSession, signUp, and signIn return. */
      describe(user: AuthUser) {
        return Session.parse({ user, roles: user.roles ?? [] })
      },

      async signUp(input: { email: string; password: string; name?: string }) {
        if (!options.signUp) {
          throw appError(
            "SIGN_UP_DISABLED",
            "Sign-up is turned off for this app."
          )
        }
        const { minLength } = options.passwords
        if (input.password.length < minLength) {
          throw appError(
            "WEAK_PASSWORD",
            `Use at least ${minLength} characters.`,
            { minLength }
          )
        }
        if (await findUserByEmail(input.email)) {
          throw appError(
            "EMAIL_TAKEN",
            "An account with this email already exists."
          )
        }
        const { passwordHash: _, ...user } = await users.create({
          email: input.email.toLowerCase(),
          name: input.name ?? null,
          passwordHash: await passwords.hash(input.password),
        })
        return {
          user: toAuthUser(user),
          session: await startSession(user.id),
        }
      },

      async signIn(email: string, password: string) {
        // Checked first so the response never reveals whether the password was right.
        if (!sessionStrategy) {
          throw appError(
            "SESSIONS_DISABLED",
            "Cookie sessions are turned off for this app. Use an API token or Basic credentials."
          )
        }
        const user = await checkPassword(email, password)
        if (!user) {
          throw appError(
            "INVALID_CREDENTIALS",
            "The email or password is incorrect."
          )
        }
        return { user, session: await startSession(user.id) }
      },

      /** Ends the session a cookie token belongs to. */
      async signOut(token: string | undefined) {
        if (token) await sessions.delete(hashToken(token))
      },

      /** Resolves an unexpired session by the digest of its token. */
      async findSessionUser(tokenHash: string) {
        const session = await sessions.findById(tokenHash, {
          select: ["userId", "expiresAt"],
        })
        if (!session) return null
        if (!(Date.parse(session.expiresAt) > Date.now())) {
          await sessions.delete(tokenHash)
          return null
        }
        const user = await users.findById(session.userId, {
          select: userFields,
        })
        return user ? toAuthUser(user) : null
      },

      async findTokenUser(token: string) {
        const [row] = await tokens.findMany({
          select: ["id", "userId", "expiresAt"],
          where: ["tokenHash", hashToken(token)],
          limit: 1,
        })
        if (!row) return null
        if (!(Date.parse(row.expiresAt) > Date.now())) {
          await tokens.delete(row.id)
          return null
        }
        const user = await users.findById(row.userId, { select: userFields })
        return user ? toAuthUser(user) : null
      },

      async createToken(
        userId: string,
        input: { name: string; expiresInDays?: number }
      ) {
        if (!bearerStrategy) {
          throw appError(
            "TOKENS_DISABLED",
            "API tokens are turned off for this app."
          )
        }
        const maxDays = bearerStrategy.ttlDays
        const days = input.expiresInDays ?? maxDays
        if (days > maxDays) {
          throw appError(
            "TOKEN_TTL_TOO_LONG",
            `API tokens can last at most ${maxDays} days.`,
            { maxDays }
          )
        }
        const { token, tokenHash } = createBearerToken()
        const { id, createdAt, expiresAt } = await tokens.create({
          userId,
          name: input.name,
          tokenHash,
          expiresAt: daysFromNow(days),
        })
        return { id, name: input.name, createdAt, expiresAt, token }
      },

      async revokeToken(userId: string, id: string) {
        const key = tokensModel.schema.shape.id.safeParse(id)
        const row = key.success
          ? await tokens.findById(key.data, { select: ["id", "userId"] })
          : null
        if (!row || row.userId !== userId) {
          throw appError("TOKEN_NOT_FOUND", `No API token with ID ${id}`)
        }
        await tokens.delete(row.id)
      },
    }
  },
})
