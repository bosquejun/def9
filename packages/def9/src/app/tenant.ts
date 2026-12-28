import { z } from "zod"

import type { AuthUser } from "./auth.ts"

/**
 * The tenant an app without a tenant provider runs every request in. Rows a
 * single-tenant app stores carry it, so the first tenant a provider adds,
 * such as the first organization, can adopt them without a migration.
 */
export const defaultTenantId = "default"

/** The header a caller names its tenant in, such as `Def9-Tenant: org_8fK2…`. */
export const tenantHeader = "def9-tenant"

/** A tenant ID as a caller sends it. */
export const tenantIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, "Expected a tenant ID")

/**
 * Whether an operation runs inside a tenant. `required` refuses a call that
 * names none, `optional` uses one when given, and operations without the
 * field ignore it.
 */
export const tenantScopeSchema = z
  .enum(["required", "optional"])
  .describe(
    'Whether the operation runs inside a tenant, such as an organization. "required" refuses a call without one, and "optional" uses it when the caller names one. Leave it out for an operation that belongs to the whole app.'
  )
export type TenantScope = z.infer<typeof tenantScopeSchema>

/** The tenant an operation runs in, as its services see it. */
export type Tenant = Readonly<{
  id: string
  /**
   * Set in an app without a tenant provider, where every call runs in this one
   * tenant. A module that treats a person and a tenant differently, such as
   * one that charges either, needs to know.
   */
  implicit?: true
}>

/** The tenant a provider resolved, with what the caller holds in it. */
export const resolvedTenantSchema = z.strictObject({
  id: tenantIdSchema,
  roles: z
    .array(z.string().min(1))
    .readonly()
    .default([])
    .describe(
      "Role IDs the caller holds in this tenant. The auth provider grants their permissions inside the tenant only, and no role held outside it counts there."
    ),
})
export type ResolvedTenant = z.output<typeof resolvedTenantSchema> &
  Pick<Tenant, "implicit">

type Awaitable<T> = T | Promise<T>

/** What someone may do now, by full permission name, app-wide or with their roles in a tenant. */
export type HolderAccess = Readonly<{
  can(permission: `${string}:${string}`): Promise<boolean>
  /** Whether they may give these roles to someone. */
  canGrantRoles(roles: readonly string[]): Promise<boolean>
}>

export const tenantProviderSchema = z.strictObject({
  sharedRoles: z
    .array(z.string().min(1))
    .readonly()
    .optional()
    .describe(
      "IDs of roles that any tenant may hold, though they belong to none of them, such as the one its owners get."
    ),
  resolve: z.custom<
    (request: {
      /** The caller, or null for a public operation. */
      user: AuthUser | null
      /**
       * What the caller named the tenant by: its ID, or another name the
       * provider knows it by, such as a slug. Resolve to the ID.
       */
      tenant: string
      /**
       * Whether the caller holds a permission app-wide, by its full name. A
       * provider that lets such a caller in also decides their roles there,
       * because the ones they hold app-wide don't count inside a tenant.
       */
      can: (permission: `${string}:${string}`) => Promise<boolean>
    }) => Awaitable<z.input<typeof resolvedTenantSchema> | null>
  >((value) => typeof value === "function"),
  isInviteOpen: z
    .custom<
      (request: {
        /** What the visitor got, such as the token in a link. */
        invite: string
        /** Whoever made the invite may have lost the access it takes. */
        accessOf: (
          userId: string,
          tenant?: { id: string; roles: readonly string[] }
        ) => HolderAccess
      }) => Awaitable<boolean>
    >((value) => typeof value === "function")
    .optional()
    .describe(
      "Whether an invite to a tenant would still work, without using it up. Auth asks it before letting someone new in while sign-up is turned off. Without it, no invite does that."
    ),
  leaveTenants: z
    .custom<(userId: string) => Awaitable<string | null>>(
      (value) => typeof value === "function"
    )
    .optional()
    .describe(
      "Takes someone out of every tenant, because their account is about to be removed. Resolve to null once done, or to the reason it can't be, for whoever is removing the account, and then change nothing. Without it, whatever the tenants keep about them stays."
    ),
})
/**
 * Decides which tenants a caller may act in. Resolving to null refuses the
 * call as if the tenant didn't exist, so a stranger learns nothing about it.
 */
export type TenantProvider = z.infer<typeof tenantProviderSchema>

/** How every transport reports a tenant problem, so callers see one shape. */
export const tenantErrors = {
  tenant_required: {
    code: "TENANT_REQUIRED",
    kind: "bad_request",
    message: "Name the tenant in the Def9-Tenant header.",
  },
  tenant_not_found: {
    code: "TENANT_NOT_FOUND",
    kind: "not_found",
    message: "Tenant not found, or you aren't a member of it.",
  },
} as const
