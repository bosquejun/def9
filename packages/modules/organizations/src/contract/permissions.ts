import { definePermissions } from "@def9/core"

/**
 * What a role can do inside an organization. A member's role grants these in
 * their own organization only.
 */
export const permissions = definePermissions({
  organizations: {
    create: {
      label: "Create",
      description:
        "Create organizations for yourself or for someone else, who gets an invite to be the first owner. App-wide only",
    },
    adopt: {
      label: "Adopt existing data",
      description:
        "Turn data from before the app had organizations into one, and become its owner. App-wide only.",
    },
    enter: {
      label: "Open any",
      description:
        "List every organization and open any of them with your own roles, such as to support its members. App-wide only",
    },
  },
  organization: {
    manage: {
      label: "Manage",
      description: "Change its name and logo, or remove the organization",
    },
  },
  members: {
    manage: {
      label: "Manage",
      description: "Invite people, change their roles and remove them",
    },
  },
})
