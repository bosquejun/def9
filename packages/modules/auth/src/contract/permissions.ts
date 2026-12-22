import { crud, definePermissions } from "@def9/core"

// Accounts come from signUp and completeSetup, so nothing creates users directly.
const { create: _, ...userPermissions } = crud("users")

/** What the module lets callers do. Roles grant these by full name, such as auth:roles.manage. */
export const permissions = definePermissions({
  users: userPermissions,
  apiKeys: {
    manage: {
      label: "Manage",
      description: "List, create and revoke API keys",
    },
  },
  roles: {
    manage: {
      label: "Manage",
      description:
        "Create roles, edit their permissions and assign them to users",
    },
  },
})
