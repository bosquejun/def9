import type { AuthUser } from "def9"
import { defaultTenantId } from "def9"
import { defineService } from "def9/server"

import organizations from "../../index.ts"
import { membersService } from "../members/service.ts"
import { membersModel, organizationsModel } from "../models.ts"

const organizationFields = ["id", "name", "createdAt"] as const

/** Organizations, and the caller's place in each. */
export const organizationsService = defineService(organizations, {
  setup: ({ model, use, options, appError, transaction }) => {
    const orgs = model(organizationsModel)
    const memberRows = model(membersModel)
    const members = use(membersService)

    async function describe(id: string, roleId: string | null) {
      const org = await orgs.findById(id, { select: organizationFields })
      if (!org) throw new Error(`Organization ${id} is missing`)
      return { ...org, roleId }
    }

    /**
     * The organization a tenant operation runs in, with the caller's role.
     * Staff who opened it without belonging to it have none.
     */
    async function current(id: string, user: AuthUser) {
      const membership = await members.find(id, user.id)
      return describe(id, membership?.roleId ?? null)
    }

    /**
     * The default tenant's organization, while nobody has claimed it. The
     * first organization created takes it over, with any rows the app stored
     * before it had organizations.
     */
    async function unclaimedDefault() {
      const org = await orgs.findById(defaultTenantId, { select: ["id"] })
      if (!org) return null
      const [member] = await memberRows.findMany({
        select: ["id"],
        where: ["organizationId", defaultTenantId],
        limit: 1,
      })
      return member ? null : org
    }

    return {
      current,

      async listFor(user: AuthUser) {
        const held = await members.byUser(user.id)
        if (!held.length) return []
        const rows = await orgs.findMany({
          select: organizationFields,
          where: ["id", held.map(({ organizationId }) => organizationId)],
          orderBy: [["name", "asc"]],
        })
        return rows.map((org) => ({
          ...org,
          roleId:
            held.find(({ organizationId }) => organizationId === org.id)
              ?.roleId ?? options.ownerRole,
        }))
      },

      create(name: string, user: AuthUser) {
        if (!options.allowCreate) {
          throw appError(
            "CREATE_DISABLED",
            "This app doesn't let people create organizations."
          )
        }
        return transaction(async () => {
          const claimed = await unclaimedDefault()
          const id = claimed ? claimed.id : (await orgs.create({ name })).id
          if (claimed) await orgs.update(id, { name })
          await members.join(id, user, options.ownerRole)
          return describe(id, options.ownerRole)
        })
      },

      async rename(id: string, name: string, user: AuthUser) {
        await orgs.update(id, { name })
        return current(id, user)
      },

      /** Every organization, by name, a page at a time. */
      browse(pagination: {
        limit: number
        cursor?: [string | number, string]
      }) {
        return orgs.findMany({
          select: organizationFields,
          orderBy: [["name", "asc"]],
          pagination,
        })
      },

      async remove(id: string) {
        await orgs.delete(id)
        return { id }
      },

      describe,
    }
  },
})
