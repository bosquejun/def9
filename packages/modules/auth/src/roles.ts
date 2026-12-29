/** The built-in role whose grants the first admin and the system actor hold. */
export const systemAdminRole = Object.freeze({
  id: "rol_system_admin-built-in",
  name: "system_admin",
})

/**
 * The built-in role for people who run a tenant, such as an organization's
 * owners. Auth adds it to apps with tenants. It's only ever held in one.
 */
export const ownerRole = Object.freeze({
  id: "rol_tenant_owner-built-in",
  name: "Owner",
})

/**
 * The built-in role that says what everyone may do, signed in or not. It's
 * never given to anyone. Like the others, its ID has to pass for a NanoID.
 */
export const publicRole = Object.freeze({
  id: "rol_for_everyone-built-in",
  name: "public",
})

/**
 * The built-in role of every signed-in person. Nothing stores who has it, so
 * nobody can lose it. API keys don't have it, or adding to it would widen them.
 */
export const authenticatedRole = Object.freeze({
  id: "rol_all_accounts-built-in",
  name: "authenticated",
})

const builtInRoles: readonly string[] = [
  systemAdminRole.id,
  ownerRole.id,
  publicRole.id,
  authenticatedRole.id,
]

/** Whether Def9 decides who has the role, so it can't be given or taken away. */
export const isAutomaticRole = (id: string) =>
  id === publicRole.id || id === authenticatedRole.id

/** Whether auth added the role, so nobody can remove it. */
export const isBuiltInRole = (id: string) => builtInRoles.includes(id)

/** The permission that controls roles, which system_admin always keeps. */
export const manageRolesPermission = "auth:roles.manage"

/**
 * The permission that opens the admin. The @def9/admin module declares it;
 * auth names it here because modules never import the admin.
 */
export const adminAccessPermission = "admin:access"

/** Modules whose permissions manage access, or open the admin. */
const accessModules = ["auth:", "admin:"]

/**
 * Whether the role may grant the permission. The automatic roles reach people
 * nobody chose, so they never manage access, and visitors only get what a
 * module marked as safe for them.
 */
export function mayGrantPermission(
  roleId: string,
  { name, visitors }: { name: string; visitors?: boolean }
) {
  if (!isAutomaticRole(roleId)) return true
  if (accessModules.some((module) => name.startsWith(module))) return false
  return roleId !== publicRole.id || visitors === true
}

/**
 * What system_admin always keeps, when an installed module declares it, so
 * someone can still open the admin and manage roles.
 */
export const keptBySystemAdmin: readonly string[] = [
  manageRolesPermission,
  adminAccessPermission,
]

/**
 * Permissions that let their holder change who can do what, including
 * giving themselves any other permission. Screens point them out.
 */
export const changesAccess: readonly string[] = [manageRolesPermission]
