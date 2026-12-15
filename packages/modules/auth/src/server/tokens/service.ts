import { defineService } from "def9/server"

import auth from "../../index.ts"
import { findStrategy } from "../../strategies.ts"
import { usersService } from "../users/service.ts"
import { daysFromNow, isExpired } from "../expiry.ts"
import { tokensModel } from "../models.ts"
import { createBearerToken, hashToken } from "../secrets.ts"

/** Issues, resolves, and revokes API tokens. */
export const tokensService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, appError, use }) => {
    const tokens = model(tokensModel)
    const users = use(usersService)
    const strategy = findStrategy(options.strategies, "bearer")

    return {
      /** Resolves the owner of an unexpired API token. */
      async findUser(token: string) {
        const [row] = await tokens.findMany({
          select: ["id", "userId", "expiresAt"],
          where: ["tokenHash", hashToken(token)],
          limit: 1,
        })
        if (!row) return null
        if (isExpired(row.expiresAt)) {
          await tokens.delete(row.id)
          return null
        }
        return users.findAuthUser(row.userId)
      },

      async create(
        userId: string,
        input: { name: string; expiresInDays?: number }
      ) {
        if (!strategy) {
          throw appError(
            "TOKENS_DISABLED",
            "API tokens are turned off for this app."
          )
        }
        const maxDays = strategy.ttlDays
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

      async revoke(userId: string, id: string) {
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
