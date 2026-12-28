import type { AuthUser } from "@def9/core"
import { defaultTenantId, ipGroup } from "@def9/core"
import {
  defineService,
  Page,
  UniqueConflictError,
  type UserAccess,
} from "@def9/core/server"

import { permissions } from "../../contract/permissions.ts"
import type { NewOrganization } from "../../contract/schemas.ts"
import { slugify } from "../../contract/slug.ts"
import organizations from "../../index.ts"
import { isService } from "../caller.ts"
import { membersService } from "../members/service.ts"
import { membersModel, organizationsModel } from "../models.ts"
import { freeSlug, isOrganizationId } from "./slug.ts"

const summaryFields = ["id", "slug", "name", "createdAt"] as const
const organizationFields = [...summaryFields, "logo"] as const
const { organizationRemoved } = organizations.contract.events

type OrganizationChanges = { name?: string; logo?: string | null }

/** Organizations, and the caller's place in each. */
export const organizationsService = defineService(organizations, {
  setup: ({
    model,
    use,
    options,
    appError,
    rateLimit,
    transaction,
    events,
  }) => {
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
     * The app's own code has none.
     */
    async function current(id: string, user: AuthUser) {
      const membership = await members.find(id, user.id)
      return describe(id, membership?.roleId ?? null)
    }

    /** One organization as whoever runs the app sees it, from outside. */
    async function managed(id: string) {
      const org = await orgs.findById(id, { select: organizationFields })
      if (!org) {
        throw appError(
          "ORGANIZATION_NOT_FOUND",
          `No organization has the ID ${id}.`
        )
      }
      await requireAdopted(id)
      return { ...org, hasOwner: (await members.owned([id])).has(id) }
    }

    async function remove(id: string) {
      const org = await orgs.findById(id, { select: ["name"] })
      // Of two people who remove it at once, one gets to tell about it.
      if ((await orgs.delete(id)) && org) {
        await events.emit(organizationRemoved, { id, name: org.name })
      }
      return { id }
    }

    async function isTaken(slug: string) {
      const [row] = await orgs.findMany({
        select: ["id"],
        where: ["slug", slug],
        limit: 1,
      })
      return row !== undefined
    }

    /** The slug someone chose, or the first free one for the name. */
    async function slugFor({ name, slug }: NewOrganization) {
      if (!slug) return freeSlug(slugify(name) || "organization", isTaken)
      if (!(await isTaken(slug))) return slug
      const free = await freeSlug(slug, isTaken)
      throw appError(
        "SLUG_TAKEN",
        `Another organization has the web address ${slug}. ${free} is free.`,
        { free }
      )
    }

    /** Runs again when someone else takes the slug first. */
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

    /** Creates an organization, and what has to exist along with it. */
    function createWith<T>(
      input: NewOrganization,
      write: (id: string) => Promise<T>
    ) {
      return withSlug(async () => {
        const { name, logo = null } = input
        const { id } = await orgs.create({
          name,
          slug: await slugFor(input),
          logo,
        })
        return write(id)
      })
    }

    /**
     * Whether nobody has adopted this organization. Only the default one can
     * be, which holds rows from before the app had organizations.
     */
    async function isUnadopted(id: string) {
      if (id !== defaultTenantId) return false
      const org = await orgs.findById(id, { select: ["id"] })
      if (!org) return false
      const [member] = await memberRows.findMany({
        select: ["id"],
        where: ["organizationId", id],
        limit: 1,
      })
      return member === undefined
    }

    /** Refuses what would strand the existing data, or keep it from being adopted. */
    async function requireAdopted(id: string) {
      if (await isUnadopted(id)) {
        throw appError(
          "NOT_ADOPTED",
          "This is data from before the app had organizations. Adopt it first."
        )
      }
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

      /** What anyone may see of the organization with this slug or ID. */
      async brand(slugOrId: string, ip: string | undefined) {
        // Only names that nobody has count. Someone who tries many, to find
        // out who uses the app, runs out, and a busy office never does.
        const attempt = await rateLimit.attempt(
          ip === undefined
            ? []
            : [
                {
                  name: "unknown-brand",
                  key: ipGroup(ip),
                  max: 30,
                  window: "15m",
                },
              ]
        )
        const [org] = await orgs.findMany({
          select: ["slug", "name", "logo"],
          where: [isOrganizationId(slugOrId) ? "id" : "slug", slugOrId],
          limit: 1,
        })
        if (!org) {
          throw appError(
            "ORGANIZATION_NOT_FOUND",
            `No organization has the web address ${slugOrId}.`
          )
        }
        await attempt.succeeded()
        return org
      },

      /** What the caller may create. `access` is what they may do app-wide. */
      async rules(user: AuthUser, access: UserAccess) {
        const allowed = await access.can(permissions.organizations.create)
        return {
          ownerRoleId: options.ownerRole,
          canCreate: !isService(user) && (options.allowCreate || allowed),
          canCreateForOthers: allowed,
        }
      },

      /** Makes the caller the first member, with the owner role. */
      async create(input: NewOrganization, user: AuthUser, access: UserAccess) {
        const allowed =
          options.allowCreate ||
          (await access.can(permissions.organizations.create))
        if (!allowed) {
          throw appError(
            "CREATE_DISABLED",
            "This app doesn't let people create organizations."
          )
        }
        return createWith(input, async (id) => {
          await members.join(id, user, options.ownerRole)
          return describe(id, options.ownerRole)
        })
      },

      adoptDefault(input: NewOrganization, user: AuthUser) {
        return withSlug(async () => {
          const id = defaultTenantId
          if (!(await isUnadopted(id)))
            throw appError(
              "DEFAULT_UNAVAILABLE",
              "The existing data already belongs to someone, or its organization was removed."
            )
          const { name, logo } = input
          await orgs.update(id, { name, slug: await slugFor(input), logo })
          await members.join(id, user, options.ownerRole)
          return describe(id, options.ownerRole)
        })
      },

      /** Changes what is given, and keeps the rest. */
      async update(id: string, changes: OrganizationChanges, user: AuthUser) {
        await orgs.update(id, changes)
        return current(id, user)
      },

      /**
       * Every organization, by name, a page at a time. Every app has a row
       * for existing data, so it only shows once someone has adopted it.
       */
      async browse(
        pagination: { limit: number; cursor?: [string | number, string] },
        search?: string
      ) {
        const page = await orgs.findMany({
          select: summaryFields,
          ...(search && { search }),
          orderBy: [["name", "asc"]],
          pagination,
        })
        const waiting = await isUnadopted(defaultTenantId)
        const shown = page.data.filter(
          ({ id }) => !(waiting && id === defaultTenantId)
        )
        const owned = await members.owned(shown.map(({ id }) => id))
        return new Page(
          shown.map((org) => ({ ...org, hasOwner: owned.has(org.id) })),
          page.pagination
        )
      },

      managed,

      async updateManaged(id: string, changes: OrganizationChanges) {
        await managed(id)
        await orgs.update(id, changes)
        return managed(id)
      },

      async removeManaged(id: string) {
        await managed(id)
        return remove(id)
      },

      remove,

      createWith,
      describe,
      isUnadopted,
    }
  },
})
