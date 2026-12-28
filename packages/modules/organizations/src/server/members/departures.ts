import { defineService } from "@def9/core/server"

import organizations from "../../index.ts"
import { membersModel, organizationsModel } from "../models.ts"

/** Joins the first few names, and counts the rest. */
function listed(names: readonly string[]) {
  const shown = names.slice(0, 3)
  const rest = names.length - shown.length
  const parts = rest ? [...shown, `${rest} more`] : shown
  return parts.length < 2
    ? parts.join("")
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`
}

/** Ends the memberships of an account that is about to be removed. */
export const departuresService = defineService(organizations, {
  lifetime: "module",
  setup: ({ model, options, transaction }) => {
    const members = model(membersModel)
    const orgs = model(organizationsModel)

    /** Names the organizations that have no other owner. */
    async function ownedAlone(userId: string, organizationIds: string[]) {
      if (!organizationIds.length) return []
      const owners = await members.findMany({
        select: ["organizationId", "userId"],
        where: [
          ["organizationId", organizationIds],
          ["roleId", options.ownerRole],
        ],
      })
      const shared = new Set(
        owners
          .filter((owner) => owner.userId !== userId)
          .map(({ organizationId }) => organizationId)
      )
      const alone = organizationIds.filter((id) => !shared.has(id))
      if (!alone.length) return []
      const found = await orgs.findMany({
        select: ["name"],
        where: ["id", alone],
        orderBy: [["name", "asc"]],
      })
      return found.map(({ name }) => name)
    }

    return {
      /**
       * Takes someone out of every organization, or resolves to why they have
       * to stay. The people who run the app can't let a new owner into an
       * organization that has data, so its last one has to hand it over.
       */
      leaveAll(userId: string) {
        return transaction(async () => {
          const rows = await members.findMany({
            select: ["id", "organizationId", "roleId"],
            where: ["userId", userId],
          })
          const owned = rows
            .filter(({ roleId }) => roleId === options.ownerRole)
            .map(({ organizationId }) => organizationId)
          const alone = await ownedAlone(userId, owned)
          if (alone.length) {
            return `They're the only owner of ${listed(alone)}. Have them make someone else an owner first, or remove the organization.`
          }
          for (const { id } of rows) await members.delete(id)
          return null
        })
      },
    }
  },
})
