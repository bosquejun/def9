import { defineResourcePolicy } from "@def9/core/server"

import auth from "../../index.ts"
import { tenantIdOf } from "../tenant.ts"
import { roleEditorService } from "./editor.ts"
import { rolesService } from "./service.ts"

/** An organization reaches its own roles, and sees the one its owners hold. */
export const rolesPolicy = defineResourcePolicy(auth, "roles", {
  scope: async ({ tenant, use }) => ({
    id: await use(rolesService).visibleIn(tenantIdOf(tenant)),
  }),
  can: {
    remove: ({ row, tenant, canGrantRoles, use }) =>
      use(roleEditorService).canRemove(row.id, {
        tenantId: tenantIdOf(tenant),
        canGrantRoles,
      }),
  },
})
