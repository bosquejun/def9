import type { AuthProvider, AuthUser } from "../app/auth.ts"
import type { ResolvedTenant, TenantProvider } from "../app/tenant.ts"
import type { Operation } from "../contract/operations.ts"
import type { InstalledPermission } from "../contract/permissions.ts"
import type { InvocationContext } from "./api.ts"
import type { createTenancy } from "./tenancy.ts"

/** Decides who holds a permission, for callers and for visitors who aren't signed in. */
export function createPermits({
  auth,
  tenants,
  permissionScope,
}: {
  auth: AuthProvider | undefined
  tenants: TenantProvider | undefined
  permissionScope: ReturnType<typeof createTenancy>["permissionScope"]
}) {
  /**
   * Whether everyone holds the permission, signed in or not. The mark counts on
   * each check, so a grant from before a module took it away opens nothing.
   */
  async function everyoneMay(
    { name, visitors }: InstalledPermission,
    tenant: ResolvedTenant | undefined
  ) {
    if (!visitors || !auth?.visitorsMay || permissionScope(tenant)) return false
    return (await auth.visitorsMay(name)) === true
  }

  return {
    async isPermitted(
      user: AuthUser | null,
      permission: InstalledPermission,
      tenant?: ResolvedTenant
    ) {
      if (!auth) return false
      // Roles held in a tenant don't reach beyond it.
      const where = permission.scope === "app" ? undefined : tenant
      const scope = permissionScope(where)
      if (
        user &&
        (await auth.hasPermission(user, permission.name, scope)) === true
      ) {
        return true
      }
      // Whatever a visitor may do, signing in never takes away.
      return everyoneMay(permission, where)
    },

    /**
     * Whether a visitor may call the operation. Never in a tenant, whether or
     * not the one they name exists, so the answer says nothing about it.
     */
    async admitsVisitor(
      { tenant }: Operation,
      permission: InstalledPermission | undefined,
      context: InvocationContext
    ) {
      if (!permission) return false
      if (
        tenants &&
        tenant &&
        (tenant === "required" ||
          context.tenant ||
          context.requestedTenant !== undefined)
      ) {
        return false
      }
      return everyoneMay(permission, undefined)
    },
  }
}
