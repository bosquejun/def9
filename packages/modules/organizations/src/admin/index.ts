import { defineAdmin } from "@def9/admin-kit"
import {
  Building06Icon,
  MailAdd01Icon,
  Settings02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons"

import { contract, permissions } from "../contract.ts"
import { findBrand } from "./brand.ts"

const organizationsAdmin = defineAdmin(contract, {
  pages: {
    "/all": () => import("./browse.tsx"),
    "/new": () => import("./create.tsx"),
    "/adopt": () => import("./adopt.tsx"),
    "/join": () => import("./join.tsx"),
  },
  settings: {
    nav: [
      {
        label: "General",
        icon: Settings02Icon,
        to: "/general",
        group: "Organization",
        inTenant: true,
      },
      {
        label: "Members",
        icon: UserGroupIcon,
        to: "/members",
        group: "Organization",
        inTenant: true,
      },
      {
        label: "Invites",
        requires: permissions.members.manage,
        icon: MailAdd01Icon,
        to: "/invites",
        group: "Organization",
        inTenant: true,
      },
    ],
    pages: {
      "/general": () => import("./general.tsx"),
      "/members": () => import("./members.tsx"),
      "/invites": () => import("./invites.tsx"),
    },
  },
  search: {
    actions: [
      // It has no sidebar item, as the switcher opens it, so search lists it.
      {
        label: "All organizations",
        requires: permissions.organizations.enter,
        icon: Building06Icon,
        to: "/all",
        staffOnly: true,
        // It's also how staff get from one organization to another.
        inTenant: "optional",
      },
      {
        label: "New organization",
        keywords: ["create", "add", "team"],
        to: "/new",
      },
    ],
    records: [
      {
        label: "Organizations",
        operation: "browseOrganizations",
        icon: Building06Icon,
        staffOnly: true,
        inTenant: "optional",
        // Choosing one opens it, where its own records can be searched.
        row: (organization: { slug: string; name: string }) => ({
          title: organization.name,
          tenant: organization.slug,
        }),
      },
    ],
  },
  tenants: {
    brand: findBrand,
    switcher: () => import("./switcher.tsx"),
    start: () => import("./start.tsx"),
    welcome: () => import("./welcome.tsx"),
  },
})

export default organizationsAdmin
