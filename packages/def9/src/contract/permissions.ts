import { z } from "zod"

const permissionKey = z.string().regex(/^[a-z][a-zA-Z0-9]*$/)
const permissionText = z.string().refine((value) => value.trim().length > 0)
const permissionScope = z
  .enum(["app", "tenant"])
  .describe(
    'Where a role may grant the permission. "tenant" lets a role held inside a tenant, such as an organization, grant it there, and a role held app-wide grant it everywhere. Use "app" when it reaches beyond one tenant, such as listing every customer: only a role held app-wide grants it. Defaults to "tenant".'
  )
const permissionInfo = z.strictObject({
  description: permissionText,
  label: permissionText.optional(),
  scope: permissionScope.default("tenant"),
})
const permissionDefinitions = z.record(
  permissionKey,
  z.union([permissionInfo, z.record(permissionKey, permissionInfo)])
)

export const permissionSchema = permissionInfo
  .extend({
    // Always set by definePermissions(), so only its argument has the default.
    scope: permissionScope,
    name: z
      .string()
      .regex(/^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*)?$/)
      .describe(
        "Where definePermissions() declares the permission, such as items.create."
      ),
  })
  .readonly()
  .describe("A permission declared with definePermissions().")
const permissionGroupSchema = z
  .record(permissionKey, permissionSchema)
  .readonly()

export const permissionsSchema = z
  .record(
    permissionKey,
    z.union([permissionSchema, permissionGroupSchema], {
      error: "Declare permissions with definePermissions()",
    })
  )
  .superRefine((permissions, context) => {
    for (const [path, { name }] of permissionEntries(permissions)) {
      if (name === path) continue
      context.addIssue({
        code: "custom",
        path: path.split("."),
        message: `Expected the permission to be named "${path}". Declare permissions with definePermissions()`,
      })
    }
  })

type PermissionDefinitions = z.input<typeof permissionDefinitions>
type PermissionGroup = z.infer<typeof permissionGroupSchema>
type Permissions = Readonly<Record<string, Permission | PermissionGroup>>

/** A permission a module declares. Operations and policies take it as a value. */
export type Permission<Name extends string = string> = Readonly<
  Omit<z.infer<typeof permissionSchema>, "name"> & { name: Name }
>

type Key<Definition> = Extract<keyof Definition, string>

/** The permissions and groups definePermissions() returns, each named by its path. */
export type ModulePermissions<Definition> = {
  readonly [Name in Key<Definition>]: Definition[Name] extends {
    description: string
  }
    ? Permission<Name>
    : {
        readonly [
          Member in Key<Definition[Name]>
        ]: Permission<`${Name}.${Member}`>
      }
}

/** Any one permission out of those a module declares. */
export type DeclaredPermission<Declared> = {
  [Name in keyof Declared]: Declared[Name] extends Permission
    ? Declared[Name]
    : Extract<Declared[Name][keyof Declared[Name]], Permission>
}[keyof Declared]

/**
 * Returns the list, get, create, update, and remove permissions a resource
 * uses, described with the given plural noun. Spread it into a group.
 */
export function crud(noun: string) {
  const name = permissionText.parse(noun)
  return {
    list: { label: "List", description: `List ${name}` },
    get: { label: "View", description: `View ${name}` },
    create: { label: "Create", description: `Create ${name}` },
    update: { label: "Update", description: `Update ${name}` },
    remove: { label: "Remove", description: `Remove ${name}` },
  }
}

/**
 * Declares the permissions and permission groups of a module. Pass the result
 * to the contract, and its members to the operations that require them, as in
 * `auth: permissions.items.moderate`.
 */
export function definePermissions<
  const Definition extends PermissionDefinitions,
>(definition: Definition): ModulePermissions<Definition> {
  const named = Object.entries(permissionDefinitions.parse(definition)).map(
    ([name, entry]) => {
      const single = permissionInfo.safeParse(entry)
      if (single.success) return [name, { name, ...single.data }]
      const members = Object.entries(entry).map(([member, info]) => [
        member,
        { name: `${name}.${member}`, ...info },
      ])
      return [name, Object.fromEntries(members)]
    }
  )
  return permissionsSchema.parse(
    Object.fromEntries(named)
  ) as ModulePermissions<Definition>
}

/** Access level an operation gets when its definition omits `auth`. */
export const defaultOperationAuth = "authenticated"

const accessLevels = [
  z.literal("public"),
  z.literal("authenticated"),
  permissionSchema,
] as const

export const operationAuthSchema = z
  .union(accessLevels)
  .default(defaultOperationAuth)
  .describe(
    'Who can call the operation. "public" allows anyone. "authenticated" requires a caller the auth provider identifies from a secret credential such as a session or API key. A permission from definePermissions(), such as permissions.items.create, also requires the caller to hold it. Defaults to "authenticated".'
  )

export const resourceAuthSchema = z
  .union([...accessLevels, permissionGroupSchema])
  .default(defaultOperationAuth)
  .describe(
    'Who can call the operations. One permission covers all of them. A permission group, such as permissions.items, gives each operation the permission with its name; getMany uses get. Defaults to "authenticated".'
  )

/** A permission an installed module declares, under its full name. */
export type InstalledPermission = Permission<`${string}:${string}`>

export function isPermission(
  entry: Permission | PermissionGroup
): entry is Permission {
  return permissionSchema.safeParse(entry).success
}

function permissionEntries(
  permissions: Permissions
): [path: string, permission: Permission][] {
  return Object.entries(permissions).flatMap(([name, entry]) =>
    isPermission(entry)
      ? [[name, entry] satisfies [string, Permission]]
      : Object.entries(entry).map(
          ([member, permission]): [string, Permission] => [
            `${name}.${member}`,
            permission,
          ]
        )
  )
}

/** Lists a module's permissions by full name, such as `feedback:items.create`. */
export function installedPermissions(
  moduleId: string,
  permissions: Permissions = {}
): InstalledPermission[] {
  return permissionEntries(permissions).map(([path, permission]) => ({
    ...permission,
    name: `${moduleId}:${path}`,
  }))
}

/** Whether the module declares this permission, not just another with its name. */
export function declaresPermission(
  permissions: Permissions | undefined,
  { name, description }: Permission
) {
  return permissionEntries(permissions ?? {}).some(
    ([path, declared]) => path === name && declared.description === description
  )
}

/** The names, without the module ID, of the permissions only a role held app-wide grants. */
export function appWidePermissions(permissions: Permissions = {}) {
  return new Set(
    permissionEntries(permissions)
      .filter(([, { scope }]) => scope === "app")
      .map(([path]) => path)
  )
}

/** The permission one resource operation needs, given the resource's `auth`. */
export function resourceOperationAuth(
  auth: z.output<typeof resourceAuthSchema>,
  operation: string
): z.output<typeof operationAuthSchema> {
  if (typeof auth === "string" || isPermission(auth)) return auth
  const name = operation === "getMany" ? "get" : operation
  if (!Object.hasOwn(auth, name)) {
    throw new Error(
      `The resource's ${operation} operation needs a "${name}" permission in its permission group`
    )
  }
  return auth[name]
}
