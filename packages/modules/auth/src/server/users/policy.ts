import { defineResourcePolicy } from "def9/server"

import auth from "../../index.ts"
import { rolesService } from "../roles/service.ts"

export const usersPolicy = defineResourcePolicy(auth, "users", {
  can: {
    remove: async ({ row, use }) =>
      !(await use(rolesService).isLastSystemAdmin(row.id)),
  },
})
