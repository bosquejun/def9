import type { AuthProvider, AuthUser } from "../app/auth.ts"
import type { ResolvedTenant, TenantProvider } from "../app/tenant.ts"
import { PublicAppError } from "../contract/errors.ts"
import type { Module } from "../contract/module.ts"
import {
  installedPermissions,
  type InstalledPermission,
  type Permission,
} from "../contract/permissions.ts"
import type { createPermits } from "./permits.ts"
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
  tenants,
  permissionScope,
  isPermitted,
  installed,
  modules,
}: {
  auth: AuthProvider | undefined
  user: AuthUser | null
  tenant: ResolvedTenant | undefined
  tenants: TenantProvider | undefined
  permissionScope: ReturnType<typeof createTenancy>["permissionScope"]
  isPermitted: ReturnType<typeof createPermits>["isPermitted"]
  /** The permission of the operation's own module, under its full name. */
  installed: (permission: Permission) => InstalledPermission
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

  /** What a removed account left behind, such as an invite, does nothing. */
  async function exists(userId: string) {
    return !auth?.accountExists || (await auth.accountExists(userId)) === true
  }

  return {
    async grantedPermissions() {
      const granted: string[] = []
      for (const { id, contract } of modules()) {
        const declared = installedPermissions(id, contract.permissions)
        for (const permission of declared) {
          if (await isPermitted(user, permission, tenant))
            granted.push(permission.name)
        }
      }
      return granted
    },
    canGrantRoles: (roles: readonly string[]) => mayGrant(user, roles, tenant),
    accessOf(userId: string, where?: ResolvedTenant): UserAccess {
      const holder = { id: userId }
      return {
        can: async (permission) =>
          (await exists(userId)) &&
          isPermitted(holder, installed(permission), where),
        canGrantRoles: async (roles) =>
          (await exists(userId)) && mayGrant(holder, roles, where),
      }
    },
    async leaveTenants(userId: string) {
      const reason = await tenants?.leaveTenants?.(userId)
      if (reason) throw new PublicAppError("IN_USE", reason)
    },
    async isInvited(invite: string) {
      if (!tenants?.isInviteOpen || !auth) return false
      const open = await tenants.isInviteOpen({
        invite,
        accessOf(userId, where) {
          const holder = { id: userId }
          const scope = permissionScope(where)
          return {
            can: async (name) =>
              (await exists(userId)) &&
              (await auth.hasPermission(holder, name, scope)) === true,
            canGrantRoles: async (roles) =>
              (await exists(userId)) && mayGrant(holder, roles, where),
          }
        },
      })
      return open === true
    },
  }
}
