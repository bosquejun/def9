import { defineAdmin } from "@def9/admin-kit"
import { LockPasswordIcon, UserLock01Icon } from "@hugeicons/core-free-icons"

import { contract } from "../contract.ts"

const authAdmin = defineAdmin(contract, {
  settings: {
    nav: [
      {
        label: "Password",
        icon: LockPasswordIcon,
        to: "/password",
        group: "Personal",
      },
      {
        label: "Roles",
        icon: UserLock01Icon,
        to: "/roles",
        group: "Access",
      },
    ],
    pages: {
      "/password": () => import("./password.tsx"),
      "/roles": () => import("./roles/list.tsx"),
      "/roles/new": () => import("./roles/new.tsx"),
      "/roles/$id": () => import("./roles/role.tsx"),
    },
  },
  account: {
    signIn: () => import("./sign-in.tsx"),
    menu: () => import("./account-menu.tsx"),
  },
})

export default authAdmin
