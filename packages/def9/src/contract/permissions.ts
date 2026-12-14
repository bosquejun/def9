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

/** Access level an operation gets when its definition omits `auth`. */
export const defaultOperationAuth = "authenticated"

export const operationAuthSchema = z
  .union([
    z.literal("public"),
    z.literal("authenticated"),
    z.strictObject({
      permission: z
        .string()
        .regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)?$/),
    }),
  ])
  .default(defaultOperationAuth)
  .describe(
    'Who can call the operation. "public" allows anyone. "authenticated" requires a caller the auth provider identifies from a secret credential such as a session or API key. { permission } also requires a declared module permission. Defaults to "authenticated".'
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
