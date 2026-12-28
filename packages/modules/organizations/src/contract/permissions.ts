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
        "Create organizations for yourself or for someone else, who gets an invite to be the first owner",
      scope: "app",
    },
    adopt: {
      label: "Adopt existing data",
      description:
        "Turn data from before the app had organizations into one, and become its owner",
      scope: "app",
    },
    read: {
      label: "View",
      description:
        "List every organization, with its name, logo and whether it has an owner. Opens none of them",
      scope: "app",
    },
    update: {
      label: "Update",
      description: "Change any organization's name and logo",
      scope: "app",
    },
    remove: {
      label: "Remove",
      description: "Remove any organization, with its members and invites",
      scope: "app",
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
