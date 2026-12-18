/** The built-in role whose grants the first admin and the system actor hold. */
export const systemAdminRole = Object.freeze({
  id: "rol_system_admin-built-in",
  name: "system_admin",
})

/** The permission that controls roles, which system_admin always keeps. */
export const manageRolesPermission = "auth:roles.manage"

/**
 * The permission that opens the admin. The @def9/admin module declares it;
 * auth names it here because modules never import the admin.
 */
export const adminAccessPermission = "admin:access"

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
