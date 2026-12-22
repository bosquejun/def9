import { defineResourcePolicy } from "@def9/core/server"

import auth from "../../index.ts"
import { rolesService } from "../roles/service.ts"

export const usersPolicy = defineResourcePolicy(auth, "users", {
  can: {
    async remove({ row, authUser, use }) {
      const roles = use(rolesService)
      return (
        (await roles.canActOn(authUser.id, row.id)) &&
        // Given up before the user is removed, so admins removed at the same
        // moment can't each count on the other staying.
        (await roles.releaseSystemAdmin(row.id))
      )
    },
  },
})
