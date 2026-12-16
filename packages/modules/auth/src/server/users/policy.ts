import { defineResourcePolicy } from "def9/server"

import auth from "../../index.ts"
import { rolesService } from "../roles/service.ts"

export const usersPolicy = defineResourcePolicy(auth, "users", {
  can: {
    async remove({ row, authUser, use }) {
      const roles = use(rolesService)
      return (
        (await roles.canActOn(authUser.id, row.id)) &&
        !(await roles.isLastSystemAdmin(row.id))
      )
    },
  },
})
