import type { AuthUser } from "@def9/core"
import { defineService } from "@def9/core/server"

import organizations from "../../index.ts"
import { profileOf, type CanGrantRoles } from "../caller.ts"
import { membersModel, organizationsModel } from "../models.ts"

const memberFields = [
  "id",
  "userId",
  "roleId",
  "email",
  "name",
  "createdAt",
] as const

type MemberRow = {
  userId: string
  roleId: string
  email: string | null
  name: string | null
  createdAt: string
}

/** A member as the API returns them. */
export function toMember(row: MemberRow) {
  return {
    id: row.userId,
    email: row.email,
    name: row.name,
    roleId: row.roleId,
    joinedAt: row.createdAt,
  }
}

/** Who belongs to which organization, and with which role. */
export const membersService = defineService(organizations, {
  setup: ({ model, appError, options, transaction }) => {
    const members = model(membersModel)

    async function find(organizationId: string, userId: string) {
      const [row] = await members.findMany({
        select: memberFields,
        where: [
          ["organizationId", organizationId],
          ["userId", userId],
        ],
        limit: 1,
      })
      return row ?? null
    }

    async function get(organizationId: string, userId: string) {
      const row = await find(organizationId, userId)
      if (!row) {
        throw appError(
          "MEMBER_NOT_FOUND",
          `No member of this organization has the ID ${userId}.`
        )
      }
      return row
    }

    /** Refuses a change that would leave no member with the owner role. */
    async function keepAnOwner(organizationId: string, userId: string) {
      const owners = await members.findMany({
        select: ["userId"],
        where: [
          ["organizationId", organizationId],
          ["roleId", options.ownerRole],
        ],
        limit: 2,
      })
      if (owners.length === 1 && owners[0].userId === userId) {
        throw appError(
          "LAST_OWNER",
          "An organization needs at least one member with the owner role. Give it to someone else first."
        )
      }
    }

    /**
     * The member, once the caller may act on them: only with every permission
     * of the member's role, and of the one they are to get.
     */
    async function getManageable(
      organizationId: string,
      userId: string,
      canGrant: CanGrantRoles,
      nextRoles: readonly string[] = []
    ) {
      const row = await get(organizationId, userId)
      if (!(await canGrant([row.roleId, ...nextRoles]))) {
        throw appError(
          "ROLE_NOT_ALLOWED",
          "This member's role, or the one you chose, grants permissions you don't have."
        )
      }
      return row
    }

    /** Reads the member again for a write, which their checked role must still allow. */
    async function getUnchanged(
      organizationId: string,
      userId: string,
      checkedRole: string
    ) {
      const row = await get(organizationId, userId)
      if (row.roleId !== checkedRole) {
        throw appError(
          "ROLE_NOT_ALLOWED",
          "This member's role just changed. Reload and try again."
        )
      }
      return row
    }

    async function removeRow(
      organizationId: string,
      row: { id: string; userId: string; roleId: string }
    ) {
      if (row.roleId === options.ownerRole) {
        await keepAnOwner(organizationId, row.userId)
      }
      await members.delete(row.id)
      return { id: row.userId }
    }

    return {
      find,

      /** Which of these have an owner. One made for someone else waits for them. */
      async owned(organizationIds: readonly string[]) {
        if (!organizationIds.length) return new Set<string>()
        const owners = await members.findMany({
          select: ["organizationId"],
          where: [
            ["organizationId", [...organizationIds]],
            ["roleId", options.ownerRole],
          ],
        })
        return new Set(owners.map(({ organizationId }) => organizationId))
      },

      /** Everyone in the organization, by when they joined. */
      async list(organizationId: string) {
        const rows = await members.findMany({
          select: memberFields,
          where: ["organizationId", organizationId],
          orderBy: [["createdAt", "asc"]],
        })
        return rows.map(toMember)
      },

      /** Organizations the user belongs to, with their role in each. */
      byUser(userId: string) {
        return members.findMany({
          select: ["organizationId", "roleId"],
          where: ["userId", userId],
        })
      },

      /** Adds the user, or keeps their current role if they already belong. */
      async join(organizationId: string, user: AuthUser, roleId: string) {
        const existing = await find(organizationId, user.id)
        if (existing) return existing
        await members.create({
          organizationId,
          userId: user.id,
          roleId,
          ...profileOf(user),
        })
        return get(organizationId, user.id)
      },

      async changeRole(
        organizationId: string,
        userId: string,
        roleId: string,
        canGrant: CanGrantRoles
      ) {
        const checked = await getManageable(organizationId, userId, canGrant, [
          roleId,
        ])
        return transaction(async () => {
          const row = await getUnchanged(organizationId, userId, checked.roleId)
          if (row.roleId === roleId) return toMember(row)
          if (row.roleId === options.ownerRole) {
            await keepAnOwner(organizationId, userId)
          }
          await members.update(row.id, { roleId })
          return toMember(await get(organizationId, userId))
        })
      },

      async remove(
        organizationId: string,
        userId: string,
        canGrant: CanGrantRoles
      ) {
        const checked = await getManageable(organizationId, userId, canGrant)
        return transaction(async () =>
          removeRow(
            organizationId,
            await getUnchanged(organizationId, userId, checked.roleId)
          )
        )
      },

      /** Takes the caller out. Nobody needs a permission to leave. */
      leave(organizationId: string, userId: string) {
        return transaction(async () =>
          removeRow(organizationId, await get(organizationId, userId))
        )
      },
    }
  },
})

/**
 * What the tenant provider reads on every request in an organization. It
 * also refreshes the email and name kept with the membership when they change.
 */
export const membershipLookup = defineService(organizations, {
  lifetime: "module",
  setup: ({ model }) => {
    const members = model(membersModel)
    const orgs = model(organizationsModel)
    return {
      async idOfSlug(slug: string) {
        const [org] = await orgs.findMany({
          select: ["id"],
          where: ["slug", slug],
          limit: 1,
        })
        return org?.id ?? null
      },

      async exists(organizationId: string) {
        const org = await orgs.findById(organizationId, { select: ["id"] })
        return org !== null
      },

      async roleIn(organizationId: string, user: AuthUser) {
        const [row] = await members.findMany({
          select: ["id", "roleId", "email", "name"],
          where: [
            ["organizationId", organizationId],
            ["userId", user.id],
          ],
          limit: 1,
        })
        if (!row) return null
        const profile = profileOf(user)
        // A program acting for the app carries no profile to copy.
        const changed =
          user.principal !== "service" &&
          (profile.email !== row.email || profile.name !== row.name)
        if (changed) {
          await members.update(row.id, profile)
        }
        return row.roleId
      },
    }
  },
})
