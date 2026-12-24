import billing from "@def9/billing"
import { before, defineContract, defineModule } from "@def9/core"
import organizations from "@def9/organizations"
import { z } from "zod"

/** Writes what someone reads when their organization has no room left. */
export type LimitMessage = (full: {
  /** How many members the plan allows. */
  limit: number
}) => string

const defaultMessage: LimitMessage = ({ limit }) =>
  `Your plan allows ${limit} ${limit === 1 ? "member" : "members"}, and open invites count too.`

const planLimitsOptionsSchema = z
  .strictObject({
    limit: z
      .string()
      .min(1)
      .default("members")
      .describe(
        "The name your plans give the member limit, as in limits: { members: 3 }. Defaults to members."
      ),
    message: z
      .custom<LimitMessage>(
        (value) => typeof value === "function",
        "Expected a function that returns the message, such as ({ limit }) => `Your plan includes ${limit} seats.`"
      )
      // Zod calls a function to get the default, so this one returns it.
      .default(() => defaultMessage)
      .describe(
        "Writes what someone reads when an invite is refused. It gets the plan's limit."
      ),
  })
  .describe("Options for installing the plan-limits extension.")

export type PlanLimitsOptions = z.output<typeof planLimitsOptionsSchema>

/**
 * Plan limits: an extension that refuses an invite to an organization whose
 * members and open invites already fill its billing plan.
 */
const planLimits = defineModule({
  id: "plan-limits",
  contract: defineContract({ operations: {} }),
  options: planLimitsOptionsSchema,
  adds: { memberLimit: before(organizations, "createInvite") },
  needs: [billing],
  server: () => import("./server/handlers.ts"),
})

export default planLimits
