import type { AuthUser } from "def9"
import { defineService } from "def9/server"

import organizations from "../../index.ts"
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

      async create(organizationId: string, roleId: string, createdBy: string) {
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

      /** Joins the invite's organization and uses the invite up. */
      accept(token: string, user: AuthUser) {
        return transaction(async () => {
          const [invite] = await invites.findMany({
            select: ["id", "organizationId", "roleId", "expiresAt"],
            where: ["tokenHash", hashToken(token)],
            limit: 1,
          })
          if (!invite) throw invalid()
          await invites.delete(invite.id)
          if (invite.expiresAt <= new Date().toISOString()) throw invalid()
          const member = await members.join(
            invite.organizationId,
            user,
            invite.roleId
          )
          return orgs.describe(invite.organizationId, member.roleId)
        })
      },
    }
  },
})
