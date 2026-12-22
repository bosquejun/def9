import { defineResourcePolicy } from "@def9/core/server"

import auth from "../../index.ts"
import { systemAdminRole } from "../../roles.ts"

export const rolesPolicy = defineResourcePolicy(auth, "roles", {
  can: { remove: ({ row }) => row.id !== systemAdminRole.id },
})
