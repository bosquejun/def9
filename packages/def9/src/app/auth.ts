import { z } from "zod"

const authCredentialsSchema = z.strictObject({
  authorization: z.string().optional(),
  cookie: z.string().optional(),
  ip: z
    .string()
    .min(1)
    .optional()
    .describe("IP address the request came from, for rate limits."),
  userAgent: z
    .string()
    .optional()
    .describe(
      "The caller's User-Agent header, such as to tell sessions apart."
    ),
  tenant: z
    .string()
    .optional()
    .describe(
      "The Def9-Tenant header: which tenant, such as an organization, the request is for."
    ),
  secure: z
    .boolean()
    .optional()
    .describe(
      "Whether the request arrived over HTTPS. Selects the __Host- session cookie. Treated as true when omitted."
    ),
})
/** The user ID of the system actor. No caller or auth provider can claim it. */
export const systemUserId = "system"

export const authUserSchema = z.looseObject({
  id: z
    .string()
    .min(1)
    .refine(
      (id) => id !== systemUserId,
      `The user ID "${systemUserId}" is reserved for the system actor`
    ),
  principal: z
    .enum(["user", "service"])
    .optional()
    .describe(
      "Whether the caller is a person or another program, such as one using an API key. Defaults to user."
    ),
  tenantAccess: z
    .object({
      id: z.string().min(1).describe("ID of the tenant."),
      roles: z
        .array(z.string().min(1))
        .readonly()
        .default([])
        .describe("IDs of the roles the caller holds in it."),
    })
    .optional()
    .describe(
      "Set for a caller that belongs to one tenant, such as an organization's API key. It works in that tenant only, with these roles."
    ),
})

export type AuthCredentials = z.infer<typeof authCredentialsSchema>
export type AuthUser = z.infer<typeof authUserSchema>
type Awaitable<T> = T | Promise<T>

/**
 * The tenant a permission is checked in, for an operation that runs in one.
 * The roles are those the tenant provider says the user holds there, and they
 * grant their permissions inside that tenant only.
 */
export type PermissionScope = Readonly<{
  tenant: string
  roles: readonly string[]
  /** Roles that any tenant may hold, though they belong to none of them. */
  shared: readonly string[]
}>

export const authProviderSchema = z.strictObject({
  resolve: z.custom<
    (credentials: AuthCredentials) => Awaitable<AuthUser | null>
  >((value) => typeof value === "function"),
  hasPermission: z.custom<
    (
      user: AuthUser,
      name: `${string}:${string}`,
      scope?: PermissionScope
    ) => Awaitable<boolean>
  >((value) => typeof value === "function"),
  canGrantRoles: z
    .custom<
      (
        user: AuthUser,
        roles: readonly string[],
        scope?: PermissionScope
      ) => Awaitable<boolean>
    >((value) => typeof value === "function")
    .optional()
    .describe(
      "Whether the caller may give these roles to someone, or take them away: only with every permission the roles grant. Inside a tenant, only the roles in scope count. Modules that let callers hand out roles, such as organizations, need it."
    ),
  visitorsMay: z
    .custom<(name: `${string}:${string}`) => Awaitable<boolean>>(
      (value) => typeof value === "function"
    )
    .optional()
    .describe(
      "Whether everyone holds the permission, including visitors who aren't signed in. Def9 only asks about permissions that a module marked with visitors: true, and never inside a tenant. Without it, visitors only reach public operations."
    ),
  accountExists: z
    .custom<(userId: string) => Awaitable<boolean>>(
      (value) => typeof value === "function"
    )
    .optional()
    .describe(
      "Whether the user, or the program with this ID, still exists. Def9 asks before something they left behind acts for them, such as an invite. Return true for an ID this provider doesn't keep. Without it, everyone counts as existing."
    ),
})
export type AuthProvider = z.infer<typeof authProviderSchema>

export const operationCallerSchema = z
  .union([
    z.strictObject({ credentials: authCredentialsSchema }),
    z.strictObject({ authUser: authUserSchema }),
  ])
  .optional()

/** Explains how to fix an operation that needs a caller in an app without an auth provider. */
export function missingAuthProviderMessage(operation: string) {
  return `Operation ${operation} requires an auth provider. Operations require an authenticated caller unless they set auth: "public". Install a module that provides one, such as modules: [auth()] from @def9/auth, or set auth: "public" on ${operation}.`
}
