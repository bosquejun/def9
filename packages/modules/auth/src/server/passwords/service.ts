import { defineService } from "@def9/core/server"

import auth from "../../index.ts"
import { identitiesService } from "../identities/service.ts"
import { usersService } from "../users/service.ts"
import {
  sessionsService,
  type Caller,
  type Client,
} from "../sessions/service.ts"
import { createPasswordHasher, pepperFromEnv } from "./hasher.ts"
import { signInRules } from "./limits.ts"
import { resetsService } from "./resets.ts"
import { rolesService } from "../roles/service.ts"

/** Checks, changes, and resets account passwords. */
export const passwordsService = defineService(auth, {
  lifetime: "module",
  setup: ({ options, appError, rateLimit, use, transaction }) => {
    const hasher = createPasswordHasher(options.pepper ?? pepperFromEnv())
    const users = use(usersService)
    const sessions = use(sessionsService)
    const identities = use(identitiesService)
    const resets = use(resetsService)
    const roles = use(rolesService)

    function requireStrong(password: string) {
      const { minLength } = options.passwords
      if (password.length >= minLength) return
      throw appError("WEAK_PASSWORD", `Use at least ${minLength} characters.`, {
        minLength,
      })
    }

    /** Finds the user whose password matches, with the hash that is now stored. */
    async function verify(
      email: string,
      password: string,
      ip: string | undefined
    ) {
      const attempt = await rateLimit.attempt(
        signInRules(options.signInLimits, email, ip)
      )
      const user = await users.findByEmail(email)
      const { valid, rehash } = await hasher.verify(
        password,
        user?.passwordHash ?? null
      )
      if (!user?.passwordHash || !valid) return null
      await attempt.succeeded()
      const { passwordHash, ...row } = user
      if (!rehash) return { user: row, passwordHash }
      // Moves the hash to the current pepper and cost after a correct password,
      // unless the password changed in the meantime.
      const updated = await hasher.hash(password)
      const replaced = await users.setPasswordHash(
        user.id,
        updated,
        passwordHash
      )
      return { user: row, passwordHash: replaced ? updated : passwordHash }
    }

    /** Whether the password checked earlier is still the user's password. */
    async function isCurrent(
      userId: string,
      password: string,
      checkedHash: string
    ) {
      const stored = await users.findPasswordHash(userId)
      if (stored === checkedHash) return true
      // Another sign-in may have rehashed the same password.
      return (await hasher.verify(password, stored)).valid
    }

    return {
      requireStrong,
      hash: hasher.hash,

      /**
       * Returns the caller whose password matches, taking the same time either
       * way. Refuses with RATE_LIMITED after too many wrong passwords.
       */
      async check(email: string, password: string, ip: string | undefined) {
        const found = await verify(email, password, ip)
        return found && users.toAuthUser(found.user)
      },

      /** Checks a password as check() does, and starts a session. */
      async signIn(email: string, password: string, client: Client = {}) {
        const found = await verify(email, password, client.ip)
        if (!found) return null
        const { user, passwordHash } = found
        let session: Awaited<ReturnType<typeof sessions.start>>
        try {
          session = await sessions.start(user.id, client)
        } catch (error) {
          // The user was removed while their password was being checked.
          if ((await users.findPasswordHash(user.id)) === null) return null
          throw error
        }
        // Checking a password takes a while. One that changed meanwhile has
        // already ended the user's sessions, and would miss this one.
        if (!(await isCurrent(user.id, password, passwordHash))) {
          await sessions.end(session?.token)
          return null
        }
        return { authUser: await users.toAuthUser(user), session }
      },

      async change(
        userId: string,
        input: { currentPassword: string; newPassword: string },
        sessionToken: string | undefined
      ) {
        const { id, passwordHash } = await users.getWithHash(userId)
        const wrongPassword = () =>
          appError("WRONG_PASSWORD", "The current password is incorrect.")
        const attempt = await rateLimit.attempt([
          { name: "change-password", key: id, max: 10, window: "15m" },
        ])
        const { valid } = await hasher.verify(
          input.currentPassword,
          passwordHash
        )
        if (!valid || !passwordHash) throw wrongPassword()
        await attempt.succeeded()
        requireStrong(input.newPassword)
        const newHash = await hasher.hash(input.newPassword)
        // Never a new password with the old sessions still signed in.
        await transaction(async () => {
          // Fails if a reset or another change replaced the password meanwhile.
          if (!(await users.setPasswordHash(id, newHash, passwordHash))) {
            throw wrongPassword()
          }
          await resets.cancel(id)
          await sessions.endAll(id, sessionToken)
        })
      },

      /** Gives an account that has no password its first one. */
      async setFirst(caller: Caller, password: string) {
        const alreadySet = () =>
          appError(
            "PASSWORD_SET",
            "This account has a password already. Change it instead."
          )
        const { id, passwordHash } = await users.getWithHash(
          caller.authUser?.id ?? ""
        )
        if (passwordHash !== null) throw alreadySet()
        await sessions.requireRecent(caller)
        requireStrong(password)
        const newHash = await hasher.hash(password)
        await transaction(async () => {
          // Another tab or a reset may have set one while this one was hashed.
          if ((await users.findPasswordHash(id)) !== null) throw alreadySet()
          await users.setPasswordHash(id, newHash)
          await resets.cancel(id)
        })
      },

      async createResetToken(issuerId: string, userId: string) {
        const { id } = await users.getWithHash(userId)
        if (!(await roles.canActOn({ id: issuerId }, id))) {
          throw appError(
            "RESET_NOT_ALLOWED",
            "This user has permissions you don't have."
          )
        }
        return resets.issue(id, issuerId)
      },

      async reset(token: string, password: string, client: Client = {}) {
        const invalidToken = () =>
          appError("INVALID_TOKEN", "The token is unknown, used or expired.")
        const reset = await resets.find(token)
        // Checked again, since either user's roles may have changed since.
        if (
          !reset ||
          !(await roles.canActOn({ id: reset.issuedBy }, reset.userId))
        ) {
          throw invalidToken()
        }
        requireStrong(password)
        const passwordHash = await hasher.hash(password)
        return transaction(async () => {
          if (!(await resets.consume(reset.userId, token))) throw invalidToken()
          const { id } = await users.getWithHash(reset.userId)
          await users.setPasswordHash(id, passwordHash)
          await sessions.endAll(id)
          // Whoever got in may have connected an account of their own, which
          // would still open this one after the new password.
          await identities.removeAll(id)
          const { passwordHash: _, ...user } = await users.getWithHash(id)
          return {
            authUser: await users.toAuthUser(user),
            session: await sessions.start(id, client),
          }
        })
      },
    }
  },
})
