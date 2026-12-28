import { defineTenantProvider } from "@def9/core/server"

import organizations from "../index.ts"
import { inviteLookup } from "./invites/lookup.ts"
import { departuresService } from "./members/departures.ts"
import { membershipLookup } from "./members/service.ts"
import { isOrganizationId } from "./organizations/slug.ts"

/**
 * Each organization is a tenant, named by its ID or its slug. A caller may act
 * only in one they belong to: a member with their membership's role, and an
 * organization's API key with the roles it was given. The people who run the
 * app manage organizations from outside.
 */
const provider: ReturnType<typeof defineTenantProvider<typeof organizations>> =
  defineTenantProvider(organizations, ({ options, use }) => {
    const lookup = use(membershipLookup)
    const invites = use(inviteLookup)
    const departures = use(departuresService)
    return {
      sharedRoles: [options.ownerRole],
      isInviteOpen: ({ invite, accessOf }) =>
        invites.isOpen(invite, (userId, organization) => {
          const { can, canGrantRoles } = accessOf(userId, organization)
          return {
            can: ({ name }) => can(`${organizations.id}:${name}`),
            canGrantRoles,
          }
        }),
      leaveTenants: (userId) => departures.leaveAll(userId),
      async resolve({ user, tenant }) {
        if (!user) return null
        const id = isOrganizationId(tenant)
          ? tenant
          : await lookup.idOfSlug(tenant)
        if (!id) return null
        const { tenantAccess } = user
        if (tenantAccess) {
          // The key may be left over from an organization that was removed.
          const own = tenantAccess.id === id && (await lookup.exists(id))
          return own ? { id, roles: tenantAccess.roles } : null
        }
        const roleId = await lookup.roleIn(id, user)
        return roleId ? { id, roles: [roleId] } : null
      },
    }
  })

export default provider
