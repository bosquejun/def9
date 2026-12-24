import billing from "@def9/billing"
import { defineHandlers } from "@def9/core/server"
import organizations from "@def9/organizations"

import planLimits from "../index.ts"
import { memberLimitService } from "./service.ts"

const handlers: ReturnType<typeof defineHandlers<typeof planLimits>> =
  defineHandlers(
    planLimits,
    {},
    {
      adds: {
        async memberLimit({ api, refuse, use }) {
          const memberLimit = use(memberLimitService)
          const { data: account } = await api(billing).getAccount({})
          const limit = memberLimit.in(account.limits)
          if (limit === null) return

          const joined = await api(organizations).listMembers({})
          // Whoever has an invite can join later without another check.
          const invited = await api(organizations).listInvites({})
          if (joined.data.length + invited.data.length >= limit) {
            throw refuse(memberLimit.message(limit))
          }
        },
      },
    }
  )

export default handlers
