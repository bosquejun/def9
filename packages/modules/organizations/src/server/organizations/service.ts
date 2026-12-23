import type { AuthUser } from "@def9/core"
import { defaultTenantId } from "@def9/core"
import { defineService, UniqueConflictError } from "@def9/core/server"

import organizations from "../../index.ts"
import { membersService } from "../members/service.ts"
import { membersModel, organizationsModel } from "../models.ts"
import { freeSlug } from "./slug.ts"

const organizationFields = ["id", "slug", "name", "createdAt"] as const
const { organizationRemoved } = organizations.contract.events

/** Organizations, and the caller's place in each. */
export const organizationsService = defineService(organizations, {
  setup: ({ model, use, options, appError, transaction, events }) => {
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

    const slugFor = (name: string) =>
      freeSlug(name, async (slug) => {
        const [row] = await orgs.findMany({
          select: ["id"],
          where: ["slug", slug],
          limit: 1,
        })
        return row !== undefined
      })

    /** Runs again when someone else takes the chosen slug first. */
    async function withSlug<T>(write: () => Promise<T>) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await transaction(write)
        } catch (error) {
          if (!(error instanceof UniqueConflictError) || attempt === 3) {
            throw error
          }
        }
      }
    }

    // Existing single-tenant rows stay reserved until an explicit adoption.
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
        return withSlug(async () => {
          const { id } = await orgs.create({ name, slug: await slugFor(name) })
          await members.join(id, user, options.ownerRole)
          return describe(id, options.ownerRole)
        })
      },

      adoptDefault(name: string, user: AuthUser) {
        return withSlug(async () => {
          const existing = await unclaimedDefault()
          if (!existing)
            throw appError(
              "DEFAULT_UNAVAILABLE",
              "The default organization already has members or no longer exists."
            )
          const { id } = existing
          await orgs.update(id, { name, slug: await slugFor(name) })
          await members.join(id, user, options.ownerRole)
          return describe(id, options.ownerRole)
        })
      },

      async rename(id: string, name: string, user: AuthUser) {
        await orgs.update(id, { name })
        return current(id, user)
      },

      /** Every organization, by name, a page at a time. */
      browse(
        pagination: { limit: number; cursor?: [string | number, string] },
        search?: string
      ) {
        return orgs.findMany({
          select: organizationFields,
          ...(search && { search }),
          orderBy: [["name", "asc"]],
          pagination,
        })
      },

      async remove(id: string) {
        const org = await orgs.findById(id, { select: ["name"] })
        // Of two people who remove it at once, one gets to tell about it.
        if ((await orgs.delete(id)) && org) {
          await events.emit(organizationRemoved, { id, name: org.name })
        }
        return { id }
      },

      describe,
    }
  },
})
