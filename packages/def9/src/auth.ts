import { z } from "zod"

const permissionKey = z.string().regex(/^[a-z][a-zA-Z0-9]*$/)
const permissionText = z.string().refine((value) => value.trim().length > 0)
const permissionInfo = z.strictObject({
  description: permissionText,
  label: permissionText.optional(),
})
const permissionGroup = z.record(permissionKey, permissionInfo)
export const permissionsSchema = z.record(
  permissionKey,
  z.union([permissionInfo, permissionGroup])
)

type Permissions = z.infer<typeof permissionsSchema>
type PermissionKey<Definition> = Extract<keyof Definition, string>
export type PermissionPath<Definition> = {
  [Name in PermissionKey<Definition>]: Definition[Name] extends {
    description: string
  }
    ? Name
    : `${Name}.${PermissionKey<Definition[Name]>}`
}[PermissionKey<Definition>]

/** Declares the permissions and permission groups available to a module. */
export function definePermissions<const Definition extends Permissions>(
  definition: Definition
) {
  return permissionsSchema.parse(definition) as Definition
}

export const operationAuthSchema = z
  .union([
    z.literal("public"),
    z.literal("user"),
    z.strictObject({
      permission: z
        .string()
        .regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)?$/),
    }),
  ])
  .describe(
    "Allows public access, requires a signed-in user, or requires a declared module permission."
  )

export function hasDeclaredPermission(
  permissions: Permissions | undefined,
  path: string
) {
  const [name, member] = path.split(".")
  if (!permissions || !Object.hasOwn(permissions, name)) return false

  const entry = permissions[name]
  const isGroup = !permissionInfo.safeParse(entry).success
  return member === undefined
    ? !isGroup
    : isGroup && Object.hasOwn(entry, member)
}

const authCredentialsSchema = z.strictObject({
  authorization: z.string().optional(),
  cookie: z.string().optional(),
})
export const authUserSchema = z.looseObject({ id: z.string().min(1) })

export type AuthCredentials = z.infer<typeof authCredentialsSchema>
export type AuthUser = z.infer<typeof authUserSchema>
type Awaitable<T> = T | Promise<T>

export const authProviderSchema = z.strictObject({
  resolve: z.custom<
    (credentials: AuthCredentials) => Awaitable<AuthUser | null>
  >((value) => typeof value === "function"),
  hasPermission: z.custom<
    (user: AuthUser, name: `${string}:${string}`) => Awaitable<boolean>
  >((value) => typeof value === "function"),
})
export type AuthProvider = z.infer<typeof authProviderSchema>

export const operationCallerSchema = z
  .union([
    z.strictObject({ credentials: authCredentialsSchema }),
    z.strictObject({ user: authUserSchema }),
  ])
  .optional()
