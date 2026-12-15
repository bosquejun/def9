/** The built-in role whose grants the first admin and the system actor hold. */
export const systemAdminRole = Object.freeze({
  id: "rol_system_admin-built-in",
  name: "system_admin",
})

/** The permission that controls roles, which system_admin always keeps. */
export const manageRolesPermission = "auth:roles.manage"
