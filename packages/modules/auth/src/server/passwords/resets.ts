import { defineService, UniqueConflictError } from "def9/server"

import auth from "../../index.ts"
import { hoursFromNow, isExpired } from "../expiry.ts"
import { passwordResetsModel } from "../models.ts"
import { rolesService } from "../roles/service.ts"
import { createSessionToken, hashToken } from "../secrets.ts"

/** Stores password reset tokens, at most one per user. Only digests are kept. */
export const resetsService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, use }) => {
    const resets = model(passwordResetsModel)
    const roles = use(rolesService)

    return {
      /**
       * Whether one user may reset another's password. A reset hands over the
       * account, so the issuer must already hold everything the user can do.
       * An app with its own hasPermission decides through auth:users.update.
       */
      async canReset(issuerId: string, userId: string) {
        return (
          options.hasPermission !== undefined ||
          roles.coversPermissions(issuerId, userId)
        )
      },

      /** Issues a token valid for an hour, replacing the user's earlier one. */
      async issue(userId: string, issuedBy: string) {
        const { token, tokenHash } = createSessionToken()
        const expiresAt = hoursFromNow(1)
        const values = { tokenHash, issuedBy, expiresAt }
        if (!(await resets.update(userId, values))) {
          try {
            await resets.create({ id: userId, ...values })
          } catch (error) {
            if (!(error instanceof UniqueConflictError)) throw error
            // Another admin issued the first one meanwhile. The later one wins.
            await resets.update(userId, values)
          }
        }
        return { token, expiresAt }
      },

      /** Finds the unexpired reset a token belongs to. */
      async find(token: string) {
        const [row] = await resets.findMany({
          select: ["id", "issuedBy", "expiresAt"],
          where: ["tokenHash", hashToken(token)],
          limit: 1,
        })
        if (!row || isExpired(row.expiresAt)) return null
        return { userId: row.id, issuedBy: row.issuedBy }
      },

      /** Uses the token up. Only one of several concurrent callers succeeds. */
      consume(userId: string, token: string) {
        return resets.delete(userId, {
          where: ["tokenHash", hashToken(token)],
        })
      },

      /** Withdraws a user's pending reset, if any. */
      async cancel(userId: string) {
        await resets.delete(userId)
      },
    }
  },
})
