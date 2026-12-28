import type { AuthUser } from "@def9/core"
import { defineService, Page } from "@def9/core/server"
import type { z } from "zod"

import type { contract } from "../../contract.ts"
import auth from "../../index.ts"
import { findStrategy } from "../../strategies.ts"
import { daysFromNow, isExpired } from "../expiry.ts"
import { apiKeysModel } from "../models.ts"
import { rolesService } from "../roles/service.ts"
import { createKey, hashToken } from "../secrets.ts"
import { appItself } from "../tenant.ts"

type Operations = typeof contract.operations
type Pagination = z.output<Operations["listApiKeys"]["input"]>["pagination"]
type NewKey = z.output<Operations["createApiKey"]["input"]>

const keyFields = ["id", "name", "createdBy", "createdAt", "expiresAt"] as const

/** Issues, resolves, and revokes the API keys other programs call the app with. */
export const apiKeysService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, appError, use, transaction }) => {
    const apiKeys = model(apiKeysModel)
    const roles = use(rolesService)
    const strategy = findStrategy(options.strategies, "bearer")

    return {
      /** Resolves the service an unexpired API key belongs to. */
      async findService(key: string): Promise<AuthUser | null> {
        const [row] = await apiKeys.findMany({
          select: ["id", "name", "tenantId", "expiresAt"],
          where: ["keyHash", hashToken(key)],
          limit: 1,
        })
        if (!row) return null
        if (isExpired(row.expiresAt)) {
          await apiKeys.delete(row.id)
          return null
        }
        const held = await roles.rolesOf(row.id, row.tenantId)
        return {
          id: row.id,
          principal: "service",
          name: row.name,
          roles: held.map(({ name }) => name),
          ...(row.tenantId !== appItself && {
            tenantAccess: {
              id: row.tenantId,
              roles: held.map(({ id }) => id),
            },
          }),
        }
      },

      async list(tenantId: string, pagination: Pagination) {
        const found = await apiKeys.findMany({
          select: keyFields,
          where: ["tenantId", tenantId],
          orderBy: [["createdAt", "desc"]],
          pagination,
        })
        const rolesOf = await roles.rolesOfKeys(found.data.map(({ id }) => id))
        return new Page(
          found.data.map((key) => ({ ...key, roles: rolesOf(key.id) })),
          found.pagination
        )
      },

      async create(
        {
          creatorId,
          tenantId,
          canGrantRoles,
        }: {
          creatorId: string
          tenantId: string
          canGrantRoles: (roles: readonly string[]) => Promise<boolean>
        },
        { name, roleIds, expiresInDays }: NewKey
      ) {
        // A custom verify replaces the lookup, so nothing would accept the key.
        if (!strategy || strategy.verify) {
          throw appError(
            "API_KEYS_DISABLED",
            "API keys are turned off for this app."
          )
        }
        const maxDays = strategy.ttlDays
        const days = expiresInDays ?? maxDays
        if (days > maxDays) {
          throw appError(
            "API_KEY_TTL_TOO_LONG",
            `API keys can last at most ${maxDays} days.`,
            { maxDays }
          )
        }
        const granted = await roles.findGrantable(
          roleIds,
          canGrantRoles,
          tenantId
        )
        return transaction(async () => {
          const { key, keyHash } = createKey()
          const { id, createdAt, expiresAt } = await apiKeys.create({
            name,
            tenantId,
            createdBy: creatorId,
            keyHash,
            expiresAt: daysFromNow(days),
          })
          for (const role of granted) await roles.assignToKey(id, role.id)
          return {
            id,
            name,
            roles: granted,
            createdBy: creatorId,
            createdAt,
            expiresAt,
            key,
          }
        })
      },

      async revoke(tenantId: string, id: string) {
        const parsed = apiKeysModel.schema.shape.id.safeParse(id)
        const revoked =
          parsed.success &&
          (await apiKeys.delete(parsed.data, {
            where: ["tenantId", tenantId],
          }))
        if (!revoked) {
          throw appError("API_KEY_NOT_FOUND", `No API key with ID ${id}`)
        }
      },
    }
  },
})
