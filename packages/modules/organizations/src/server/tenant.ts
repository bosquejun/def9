import { defineTenantProvider } from "@def9/core/server"

import organizations from "../index.ts"
import { permissions } from "../contract/permissions.ts"
import { membershipLookup } from "./members/service.ts"
import { isOrganizationId } from "./organizations/slug.ts"

/** Staff who hold it app-wide may open any organization. */
const enterAny =
  `${organizations.id}:${permissions.organizations.enter.name}` as const

/**
 * Each organization is a tenant, named by its ID or its slug. A caller may act
 * in one they belong to, where they hold their membership's role. Staff allowed to open any
 * organization act in it with their own app-wide roles.
 */
const provider: ReturnType<typeof defineTenantProvider<typeof organizations>> =
  defineTenantProvider(organizations, ({ use }) => {
    const lookup = use(membershipLookup)
    return {
      async resolve({ user, tenant, can }) {
        if (!user) return null
        const id = isOrganizationId(tenant)
          ? tenant
          : await lookup.idOfSlug(tenant)
        if (!id) return null
        const roleId = await lookup.roleIn(id, user)
        if (roleId) return { id, roles: [roleId] }
        if (!(await lookup.exists(id))) return null
        return (await can(enterAny)) ? { id, roles: [] } : null
      },
    }
  })

export default provider
