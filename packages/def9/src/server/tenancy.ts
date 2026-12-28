import {
  defaultTenantId,
  tenantIdSchema,
  type ResolvedTenant,
  type TenantProvider,
} from "../app/tenant.ts"
import type { AuthProvider } from "../app/auth.ts"
import type { Operation } from "../contract/operations.ts"
import type { InvocationContext } from "./api.ts"
import { resolveTenant } from "./tenant-provider.ts"

/** How a module's runner finds the tenant each operation runs in. */
export function createTenancy(
  provider: TenantProvider | undefined,
  auth: AuthProvider | undefined
) {
  return {
    /**
     * The tenant an operation runs in. Without a tenant provider that's
     * always the default tenant. With one, it's the tenant the caller named,
     * once the provider agrees they may act in it, or the one an enclosing
     * call resolved.
     */
    async tenantFor(
      definition: Operation,
      context: InvocationContext
    ): Promise<
      | { tenant: ResolvedTenant | undefined }
      | { kind: "tenant_required" | "tenant_not_found" }
    > {
      const scope = definition.tenant
      if (!scope) return { tenant: undefined }
      if (!provider) {
        return { tenant: { id: defaultTenantId, roles: [], implicit: true } }
      }
      if (context.tenant) return { tenant: context.tenant }
      const requested = context.requestedTenant
      if (requested === undefined) {
        return scope === "required"
          ? { kind: "tenant_required" }
          : { tenant: undefined }
      }
      if (!tenantIdSchema.safeParse(requested).success) {
        return { kind: "tenant_not_found" }
      }
      const tenant = await resolveTenant(
        provider,
        context.authUser,
        requested,
        auth
      )
      return tenant ? { tenant } : { kind: "tenant_not_found" }
    },

    /** Roles held in a tenant grant their permissions there and nowhere else. */
    permissionScope(tenant: ResolvedTenant | undefined) {
      return tenant && provider
        ? {
            tenant: tenant.id,
            roles: tenant.roles,
            shared: provider.sharedRoles ?? [],
          }
        : undefined
    },
  }
}
