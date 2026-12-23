import { defineContract, resource } from "@def9/core"

import { permissions } from "./permissions.ts"
import { User } from "./schemas.ts"

export const users = defineContract({
  api: { baseSegment: "users" },
  permissions,
  operations: {
    users: resource(User, {
      path: "/",
      auth: permissions.users,
      readOnly: ["email"],
      search: ["name", "email"],
      operations: ["list", "get", "getMany", "update", "remove"],
    }),
  },
})
