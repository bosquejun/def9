import type { Tenant } from "@def9/core"

/** Stands in for a tenant on the roles and keys that belong to the app itself. */
export const appItself = ""

/**
 * Whose roles or keys an operation is about: the organization it runs in, or
 * the app. Without organizations, everything runs in one implicit tenant.
 */
export const tenantIdOf = (tenant: Tenant | undefined) =>
  tenant && !tenant.implicit ? tenant.id : appItself
