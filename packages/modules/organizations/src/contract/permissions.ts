import { definePermissions } from "def9"

/**
 * What a role can do inside an organization. A member's role grants these in
 * their own organization only.
 */
export const permissions = definePermissions({
  organizations: {
    enter: {
      label: "Open any",
      description:
        "List every organization and open any of them with your own roles, such as to support its members. App-wide only",
    },
  },
  organization: {
    manage: {
      label: "Manage",
      description: "Rename or remove the organization",
    },
  },
  members: {
    manage: {
      label: "Manage",
      description: "Invite people, change their roles and remove them",
    },
  },
})
