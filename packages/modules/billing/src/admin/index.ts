import { defineAdmin } from "@def9/admin-kit"
import {
  CreditCardIcon,
  DashboardSquare01Icon,
  Invoice01Icon,
  PlugSocketIcon,
  Tag01Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons"

import { contract, permissions } from "../contract.ts"
import { PaymentDue } from "./account/payment-due.tsx"

/** For the people who run the app, whichever organization is open. */
const forOperators = {
  group: "Billing",
  requires: permissions.customers.read,
  staffOnly: true,
  inTenant: false,
}

const billingAdmin = defineAdmin(contract, {
  nav: [
    {
      ...forOperators,
      label: "Overview",
      to: "/",
      icon: DashboardSquare01Icon,
    },
    {
      ...forOperators,
      label: "Customers",
      to: "/customers",
      icon: UserMultiple02Icon,
    },
    {
      ...forOperators,
      label: "Invoices",
      to: "/invoices",
      icon: Invoice01Icon,
    },
    { ...forOperators, label: "Plans", to: "/plans", icon: Tag01Icon },
    {
      ...forOperators,
      label: "Connection",
      to: "/connection",
      icon: PlugSocketIcon,
    },
  ],
  pages: {
    "/": () => import("./overview.tsx"),
    "/customers": () => import("./customers.tsx"),
    "/customers/$id": () => import("./customer.tsx"),
    "/invoices": () => import("./invoices.tsx"),
    "/plans": () => import("./plans.tsx"),
    "/connection": () => import("./connection-page.tsx"),
  },
  settings: {
    // An app without organizations bills each person, who isn't in the admin.
    nav: {
      label: "Billing",
      icon: CreditCardIcon,
      group: "Organization",
      inTenant: true,
    },
    pages: { "/": () => import("./account/page.tsx") },
  },
  search: {
    records: [
      {
        label: "Customers",
        staffOnly: true,
        inTenant: false,
        operation: "listCustomers",
        icon: UserMultiple02Icon,
        row: (customer: {
          id: string
          name: string | null
          email: string | null
        }) => ({
          title: customer.name ?? customer.email ?? customer.id,
          detail: customer.name ? (customer.email ?? undefined) : undefined,
          to: "/customers/$id",
          params: { id: customer.id },
        }),
      },
    ],
  },
  widgets: [
    {
      slot: "topbar.end",
      component: PaymentDue,
      requires: permissions.subscription.manage,
      inTenant: true,
    },
  ],
})

export default billingAdmin
