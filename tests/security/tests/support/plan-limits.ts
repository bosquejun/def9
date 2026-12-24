import billing from "@def9/billing"
import { before, defineContract, defineModule } from "@def9/core"
import { defineHandlers } from "@def9/core/server"
import organizations from "@def9/organizations"

/** An extension as someone would publish it, which holds a plan's member limit. */
export const planLimits = defineModule({
  id: "plan-limits",
  contract: defineContract({ operations: {} }),
  adds: { memberLimit: before(organizations, "createInvite") },
  needs: [billing],
  server: async (): Promise<unknown> => ({ default: handlers }),
})

const handlers = defineHandlers(
  planLimits,
  {},
  {
    adds: {
      async memberLimit({ api, refuse }) {
        const { data: account } = await api(billing).getAccount({})
        const { members = 0 } = account.limits
        if (members === null) return
        const [joined, invited] = await Promise.all([
          api(organizations).listMembers({}),
          // Whoever has an invite can join without another check.
          api(organizations).listInvites({}),
        ])
        if (joined.data.length + invited.data.length >= members) {
          throw refuse(`Your plan allows ${members} members.`)
        }
      },
    },
  }
)
