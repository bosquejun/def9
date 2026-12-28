import { definePermissions } from "@def9/core"

export const permissions = definePermissions({
  subscription: {
    manage: {
      label: "Manage",
      description:
        "Choose, change or cancel an organization's plan, and see its invoices",
    },
  },
  customers: {
    read: {
      label: "View",
      description:
        "See every customer's subscription and invoices, and how billing is set up",
      scope: "app",
    },
    manage: {
      label: "Manage",
      description:
        "Cancel any customer's subscription and read it from the payment provider again",
      scope: "app",
    },
  },
})
