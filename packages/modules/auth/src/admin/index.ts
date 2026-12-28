import { defineAdmin } from "@def9/admin-kit"
import {
  UserGroupIcon,
  ShieldKeyIcon,
  ComputerPhoneSyncIcon,
  LockPasswordIcon,
  Logout01Icon,
  UserLock01Icon,
} from "@hugeicons/core-free-icons"

import { contract, permissions } from "../contract.ts"

import { UserDetails } from "./users.tsx"

const authAdmin = defineAdmin(contract, {
  resources: [
    {
      name: "users",
      label: "Users",
      to: "/users",
      icon: UserGroupIcon,
      group: "Access",
      settings: true,
      staffOnly: true,
      details: UserDetails,
    },
  ],
  settings: {
    nav: [
      {
        label: "Sign-in methods",
        icon: LockPasswordIcon,
        to: "/sign-in-methods",
        keywords: ["password", "connected accounts", "google", "github"],
        group: "Personal",
      },
      {
        label: "Sessions",
        icon: ComputerPhoneSyncIcon,
        to: "/sessions",
        group: "Personal",
      },
      {
        label: "API keys",
        requires: permissions.apiKeys.manage,
        icon: ShieldKeyIcon,
        to: "/api-keys",
        group: "Access",
        // The open organization's keys, or the app's own outside any.
        inTenant: "optional",
      },
      {
        label: "Roles",
        requires: permissions.roles.manage,
        icon: UserLock01Icon,
        to: "/roles",
        group: "Access",
        // The open organization's roles, or the app's own outside any.
        inTenant: "optional",
      },
    ],
    pages: {
      "/api-keys": () => import("./api-keys.tsx"),
      "/sign-in-methods": () => import("./sign-in-methods.tsx"),
      "/sessions": () => import("./sessions.tsx"),
      "/roles": () => import("./roles/list.tsx"),
      "/roles/new": () => import("./roles/new.tsx"),
      "/roles/$id": () => import("./roles/role.tsx"),
    },
  },
  search: {
    actions: [
      {
        label: "New role",
        keywords: ["create", "add", "permissions"],
        to: "/roles/new",
        area: "settings",
        requires: permissions.roles.manage,
        inTenant: "optional",
      },
      {
        label: "Sign out",
        keywords: ["log out", "logout", "session"],
        icon: Logout01Icon,
        run: () => import("./search-sign-out.ts"),
      },
    ],
  },
  account: {
    signIn: () => import("./sign-in.tsx"),
    menu: () => import("./account-menu.tsx"),
    pages: {
      "/return": () => import("./providers/return.tsx"),
      "/setup": () => import("./setup.tsx"),
    },
  },
})

export default authAdmin
