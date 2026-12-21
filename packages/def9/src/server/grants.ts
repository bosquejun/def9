import type { AuthProvider, AuthUser } from "../app/auth.ts"
import type { ResolvedTenant } from "../app/tenant.ts"
import type { Module } from "../contract/module.ts"
import {
  installedPermissions,
  type Permission,
} from "../contract/permissions.ts"
import type { createTenancy } from "./tenancy.ts"

/** What someone other than the caller may do right now. */
export type UserAccess = Readonly<{
  /** Whether they hold one of the module's own permissions. */
  can(permission: Permission): Promise<boolean>
  /** Whether they may give these roles to someone, or take them away. */
  canGrantRoles(roles: readonly string[]): Promise<boolean>
}>

/** What an operation's caller, or someone they act for, may do and let others do. */
export function operationGrants({
  auth,
  user,
  tenant,
  permissionScope,
  isPermitted,
  modules,
}: {
  auth: AuthProvider | undefined
  user: AuthUser | null
  tenant: ResolvedTenant | undefined
  permissionScope: ReturnType<typeof createTenancy>["permissionScope"]
  isPermitted: (
    user: AuthUser,
    permission: string,
    tenant?: ResolvedTenant
  ) => Promise<boolean>
  modules: () => readonly Module[]
}) {
  async function mayGrant(
    holder: AuthUser | null,
    roles: readonly string[],
    where: ResolvedTenant | undefined
  ) {
    if (!holder || !auth) return false
    // Never assumed, since a wrong yes lets callers raise their own access.
    if (!auth.canGrantRoles) {
      throw new Error(
        "The auth provider must implement canGrantRoles() before callers can give roles to others."
      )
    }
    const scope = permissionScope(where)
    return (await auth.canGrantRoles(holder, roles, scope)) === true
  }

  return {
    async grantedPermissions() {
      if (!user || !auth) return []
      const scope = permissionScope(tenant)
      const granted: string[] = []
      for (const { id, contract } of modules()) {
        for (const { name } of installedPermissions(id, contract.permissions)) {
          if ((await auth.hasPermission(user, name, scope)) === true)
            granted.push(name)
        }
      }
      return granted
    },
    canGrantRoles: (roles: readonly string[]) => mayGrant(user, roles, tenant),
    accessOf(userId: string, where?: ResolvedTenant): UserAccess {
      const holder = { id: userId }
      return {
        can: ({ name }) => isPermitted(holder, name, where),
        canGrantRoles: (roles) => mayGrant(holder, roles, where),
      }
    },
  }
}
