import { crud, definePermissions } from "@def9/core"

// Accounts come from signUp and completeSetup, so nothing creates users directly.
const { create: _, ...userPermissions } = crud("users")
// Accounts belong to the whole app, never to one tenant.
const scope = "app"

/** What the module lets callers do. Roles grant these by full name, such as auth:roles.manage. */
export const permissions = definePermissions({
  users: {
    list: { ...userPermissions.list, scope },
    get: { ...userPermissions.get, scope },
    update: { ...userPermissions.update, scope },
    remove: { ...userPermissions.remove, scope },
  },
  apiKeys: {
    manage: {
      label: "Manage",
      // Inside an organization, this is about the keys that belong to it.
      description: "List, create and revoke API keys",
    },
  },
  roles: {
    manage: {
      label: "Manage",
      // Inside an organization, this is about the roles that belong to it.
      description:
        "Create roles, edit their permissions and assign them to users",
    },
  },
})
