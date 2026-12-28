import { defineResourcePolicy } from "@def9/core/server"

import auth from "../../index.ts"
import { rolesService } from "../roles/service.ts"

export const usersPolicy = defineResourcePolicy(auth, "users", {
  can: {
    async remove({ row, authUser, use, leaveTenants }) {
      const roles = use(rolesService)
      if (!(await roles.canActOn(authUser.id, row.id))) return false
      // Checked first, so nobody who stays loses their organizations.
      if (await roles.isLastSystemAdmin(row.id)) return false
      // Both are given up before the user is removed, so two admins or owners
      // removed at the same moment can't each count on the other staying.
      await leaveTenants(row.id)
      return roles.releaseSystemAdmin(row.id)
    },
  },
})
