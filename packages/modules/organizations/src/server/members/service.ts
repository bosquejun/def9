import type { AuthUser } from "def9"
import { defineService } from "def9/server"

import organizations from "../../index.ts"
import { profileOf } from "../caller.ts"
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

    return {
      find,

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

      changeRole(organizationId: string, userId: string, roleId: string) {
        return transaction(async () => {
          const row = await get(organizationId, userId)
          if (row.roleId === roleId) return toMember(row)
          if (row.roleId === options.ownerRole) {
            await keepAnOwner(organizationId, userId)
          }
          await members.update(row.id, { roleId })
          return toMember(await get(organizationId, userId))
        })
      },

      remove(organizationId: string, userId: string) {
        return transaction(async () => {
          const row = await get(organizationId, userId)
          if (row.roleId === options.ownerRole) {
            await keepAnOwner(organizationId, userId)
          }
          await members.delete(row.id)
          return { id: userId }
        })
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
