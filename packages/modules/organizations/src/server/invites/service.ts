import { defaultTenantId, type AuthUser } from "@def9/core"
import { defineService } from "@def9/core/server"

import organizations from "../../index.ts"
import type { NewOrganization } from "../../contract/schemas.ts"
import type { AccessOf, CanGrantRoles } from "../caller.ts"
import { membersService } from "../members/service.ts"
import { invitesModel } from "../models.ts"
import { organizationsService } from "../organizations/service.ts"
import { createInviteToken } from "../secrets.ts"
import { inviteLookup } from "./lookup.ts"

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
    const lookup = use(inviteLookup)
    const { creatorMayInvite, hasOwner } = lookup
    const members = use(membersService)
    const orgs = use(organizationsService)
    const invalid = () =>
      appError(
        "INVALID_INVITE",
        "The invite is unknown, used or expired. Ask for a new one."
      )

    async function findValid(token: string) {
      const invite = await lookup.find(token)
      if (!invite) throw invalid()
      return invite
    }

    /** Makes an invite. Check first that the caller may give its role. */
    async function issue(
      organizationId: string,
      { roleId, firstOwner }: { roleId: string; firstOwner: boolean },
      createdBy: string
    ) {
      const { token, tokenHash } = createInviteToken()
      const expiresAt = new Date(
        Date.now() + options.inviteDays * 86_400_000
      ).toISOString()
      const { id, createdAt } = await invites.create({
        organizationId,
        tokenHash,
        roleId,
        firstOwner,
        createdBy,
        expiresAt,
      })
      return { id, roleId, createdBy, expiresAt, createdAt, token }
    }

    return {
      /**
       * Creates an organization for someone else, who becomes its first owner
       * with the invite that comes with it.
       */
      createOrganizationForOwner(input: NewOrganization, createdBy: string) {
        const invite = { roleId: options.ownerRole, firstOwner: true }
        return orgs.createWith(input, async (id) => ({
          organization: await orgs.describe(id, null),
          ownerInvite: await issue(id, invite, createdBy),
        }))
      },

      /**
       * Replaces the invite of an organization whose first owner never joined.
       * With an owner, only its own members let people in.
       */
      async renewOwnerInvite(organizationId: string, createdBy: string) {
        await orgs.managed(organizationId)
        if (
          organizationId === defaultTenantId ||
          (await hasOwner(organizationId))
        ) {
          throw appError(
            "OWNER_INVITE_UNAVAILABLE",
            organizationId === defaultTenantId
              ? "The default organization holds the app's earlier data, so adopt it instead."
              : "This organization already has an owner, who invites others."
          )
        }
        return transaction(async () => {
          const earlier = await invites.findMany({
            select: ["id"],
            where: [
              ["organizationId", organizationId],
              ["firstOwner", true],
            ],
          })
          for (const { id } of earlier) await invites.delete(id)
          return issue(
            organizationId,
            { roleId: options.ownerRole, firstOwner: true },
            createdBy
          )
        })
      },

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
        return issue(organizationId, { roleId, firstOwner: false }, createdBy)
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

      /** What the invite is for, while it would still work. */
      async preview(token: string, accessOf: AccessOf) {
        const invite = await findValid(token)
        if (!(await creatorMayInvite(invite, accessOf))) throw invalid()
        const { organizationId, roleId, expiresAt } = invite
        return {
          organization: await orgs.describe(organizationId, null),
          asOwner: roleId === options.ownerRole,
          expiresAt,
        }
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
