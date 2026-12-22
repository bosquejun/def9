import { defineHandlers } from "@def9/core/server"

import admin from "../index.ts"

type AdminHandlers = ReturnType<typeof defineHandlers<typeof admin>>

const handlers: AdminHandlers = defineHandlers(admin, {
  // The operation's permission is the check.
  getAccess: async ({ authUser, grantedPermissions }) => ({
    success: true,
    userId: authUser.id,
    permissions: await grantedPermissions(),
  }),
})

export default handlers
