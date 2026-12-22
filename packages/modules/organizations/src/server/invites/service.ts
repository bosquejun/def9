import type { AuthUser } from "@def9/core"
import { defineService } from "@def9/core/server"

import organizations from "../../index.ts"
import { permissions } from "../../contract/permissions.ts"
import type { AccessOf, CanGrantRoles } from "../caller.ts"
import { membersService } from "../members/service.ts"
import { invitesModel } from "../models.ts"
import { organizationsService } from "../organizations/service.ts"
import { createInviteToken, hashToken } from "../secrets.ts"

const inviteFields = [
  "id",
  "roleId",
  "createdBy",
  "expiresAt",
  "createdAt",
] as const

/** Single-use links that let someone join an organization. */
export const invitesService = defineService(organizations, {
  setup: ({ model, use, options, appError, transaction }) => {
    const invites = model(invitesModel)
    const members = use(membersService)
    const orgs = use(organizationsService)
    const invalid = () =>
      appError(
        "INVALID_INVITE",
        "The invite is unknown, used or expired. Ask for a new one."
      )

    async function findValid(token: string) {
      const [invite] = await invites.findMany({
        select: ["id", "organizationId", "roleId", "createdBy", "expiresAt"],
        where: ["tokenHash", hashToken(token)],
        limit: 1,
      })
      if (!invite || invite.expiresAt <= new Date().toISOString()) {
        throw invalid()
      }
      return invite
    }

    /** Whether the invite's creator could still make it today. */
    async function creatorMayInvite(
      invite: { organizationId: string; roleId: string; createdBy: string },
      accessOf: AccessOf
    ) {
      const { organizationId, roleId, createdBy } = invite
      const membership = await members.find(organizationId, createdBy)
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
      /** Invites nobody has used, newest first. Expired ones are dropped. */
      async list(organizationId: string) {
        const now = new Date().toISOString()
        const rows = await invites.findMany({
          select: inviteFields,
          where: ["organizationId", organizationId],
          orderBy: [["createdAt", "desc"]],
        })
        const expired = rows.filter(({ expiresAt }) => expiresAt <= now)
        for (const { id } of expired) await invites.delete(id)
        return rows.filter(({ expiresAt }) => expiresAt > now)
      },

      async create(
        organizationId: string,
        roleId: string,
        createdBy: string,
        canGrant: CanGrantRoles
      ) {
        if (!(await canGrant([roleId]))) {
          throw appError(
            "ROLE_NOT_ALLOWED",
            "This role grants permissions you don't have."
          )
        }
        const { token, tokenHash } = createInviteToken()
        const expiresAt = new Date(
          Date.now() + options.inviteDays * 86_400_000
        ).toISOString()
        const invite = await invites.create({
          organizationId,
          tokenHash,
          roleId,
          createdBy,
          expiresAt,
        })
        return {
          id: invite.id,
          roleId,
          createdBy,
          expiresAt,
          createdAt: invite.createdAt,
          token,
        }
      },

      async revoke(organizationId: string, id: string) {
        const removed = await invites.delete(id, {
          where: ["organizationId", organizationId],
        })
        if (!removed) {
          throw appError(
            "INVITE_NOT_FOUND",
            `No invite of this organization has the ID ${id}.`
          )
        }
        return { id }
      },

      /**
       * Joins the invite's organization and uses the invite up. Whoever made
       * it must still be able to, so losing access also ends their invites.
       */
      async accept(token: string, user: AuthUser, accessOf: AccessOf) {
        const invite = await findValid(token)
        if (!(await creatorMayInvite(invite, accessOf))) {
          // Dropped, so it can't work again if they regain access.
          await invites.delete(invite.id)
          throw invalid()
        }
        return transaction(async () => {
          // Read again, since someone else may have used it meanwhile.
          const { id, organizationId, roleId } = await findValid(token)
          await invites.delete(id)
          const member = await members.join(organizationId, user, roleId)
          return orgs.describe(organizationId, member.roleId)
        })
      },
    }
  },
})
