import { defineService } from "@def9/core/server"

import { permissions } from "../../contract/permissions.ts"
import organizations from "../../index.ts"
import type { AccessOf } from "../caller.ts"
import { invitesModel, membersModel } from "../models.ts"
import { hashToken } from "../secrets.ts"

/** Tells whether an invite still works, also before someone has signed in. */
export const inviteLookup = defineService(organizations, {
  lifetime: "module",
  setup: ({ model, options }) => {
    const invites = model(invitesModel)
    const members = model(membersModel)

    async function hasOwner(organizationId: string) {
      const owners = await members.findMany({
        select: ["id"],
        where: [
          ["organizationId", organizationId],
          ["roleId", options.ownerRole],
        ],
        limit: 1,
      })
      return owners.length > 0
    }

    /** Finds an invite that's neither used nor expired. */
    async function find(token: string) {
      const [invite] = await invites.findMany({
        select: [
          "id",
          "organizationId",
          "roleId",
          "firstOwner",
          "createdBy",
          "expiresAt",
        ],
        where: ["tokenHash", hashToken(token)],
        limit: 1,
      })
      return invite && invite.expiresAt > new Date().toISOString()
        ? invite
        : null
    }

    /** Whether the invite's creator could still make it today. */
    async function creatorMayInvite(
      invite: NonNullable<Awaited<ReturnType<typeof find>>>,
      accessOf: AccessOf
    ) {
      const { organizationId, roleId, createdBy } = invite
      // The first owner's came with the organization, until it has an owner.
      if (invite.firstOwner && !(await hasOwner(organizationId))) {
        const creator = accessOf(createdBy)
        if (await creator.can(permissions.organizations.create)) return true
      }
      const [membership] = await members.findMany({
        select: ["roleId"],
        where: [
          ["organizationId", organizationId],
          ["userId", createdBy],
        ],
        limit: 1,
      })
      const creator = accessOf(createdBy, {
        id: organizationId,
        roles: membership ? [membership.roleId] : [],
      })
      return (
        (await creator.can(permissions.members.manage)) &&
        (await creator.canGrantRoles([roleId]))
      )
    }

    return {
      find,
      hasOwner,
      creatorMayInvite,

      /** Whether accepting it would work now. */
      async isOpen(token: string, accessOf: AccessOf) {
        const invite = await find(token)
        return invite !== null && (await creatorMayInvite(invite, accessOf))
      },
    }
  },
})
