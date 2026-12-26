import { defaultTenantId } from "@def9/core"
import { defineHandlers } from "@def9/core/server"
import { countScreen } from "@def9/telemetry"

import admin from "../index.ts"
import { permissions } from "../contract.ts"
import { usageService } from "./usage/service.ts"

type AdminHandlers = ReturnType<typeof defineHandlers<typeof admin>>

const manageUsage = `${admin.id}:${permissions.manageUsage.name}`

const handlers: AdminHandlers = defineHandlers(admin, {
  // The operation's permission is the check.
  getAccess: async ({ use, authUser, tenant, grantedPermissions }) => {
    const granted = await grantedPermissions()
    const { collects, undecided } = await use(usageService).state()
    return {
      success: true,
      userId: authUser.id,
      permissions: granted,
      collectsUsage: collects,
      // An organization's owner doesn't decide for the whole app. Without
      // organizations, everything runs in the default tenant.
      asksAboutUsage:
        undecided &&
        (!tenant || tenant.id === defaultTenantId) &&
        granted.includes(manageUsage),
    }
  },
  // Keeps a total and nothing about the caller.
  countScreen: async ({ use, input }) => {
    if ((await use(usageService).state()).collects) countScreen(input.screen)
    return { success: true }
  },
  getUsageChoice: ({ use }) => use(usageService).describe(),
  chooseUsage: ({ use, input }) => use(usageService).choose(input.shares),
})

export default handlers
