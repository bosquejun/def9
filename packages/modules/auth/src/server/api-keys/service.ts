import { defineService } from "def9/server"

import auth from "../../index.ts"
import { findStrategy } from "../../strategies.ts"
import { usersService } from "../users/service.ts"
import { daysFromNow, isExpired } from "../expiry.ts"
import { apiKeysModel } from "../models.ts"
import { createKey, hashToken } from "../secrets.ts"

/** Issues, resolves, and revokes API keys. */
export const apiKeysService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, appError, use }) => {
    const apiKeys = model(apiKeysModel)
    const users = use(usersService)
    const strategy = findStrategy(options.strategies, "bearer")

    return {
      /** Resolves the owner of an unexpired API key. */
      async findUser(key: string) {
        const [row] = await apiKeys.findMany({
          select: ["id", "userId", "expiresAt"],
          where: ["keyHash", hashToken(key)],
          limit: 1,
        })
        if (!row) return null
        if (isExpired(row.expiresAt)) {
          await apiKeys.delete(row.id)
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
            "API_KEYS_DISABLED",
            "API keys are turned off for this app."
          )
        }
        const maxDays = strategy.ttlDays
        const days = input.expiresInDays ?? maxDays
        if (days > maxDays) {
          throw appError(
            "API_KEY_TTL_TOO_LONG",
            `API keys can last at most ${maxDays} days.`,
            { maxDays }
          )
        }
        const { key, keyHash } = createKey()
        const { id, createdAt, expiresAt } = await apiKeys.create({
          userId,
          name: input.name,
          keyHash,
          expiresAt: daysFromNow(days),
        })
        return { id, name: input.name, createdAt, expiresAt, key }
      },

      async revoke(userId: string, id: string) {
        const parsed = apiKeysModel.schema.shape.id.safeParse(id)
        const row = parsed.success
          ? await apiKeys.findById(parsed.data, { select: ["id", "userId"] })
          : null
        if (!row || row.userId !== userId) {
          throw appError("API_KEY_NOT_FOUND", `No API key with ID ${id}`)
        }
        await apiKeys.delete(row.id)
      },
    }
  },
})
