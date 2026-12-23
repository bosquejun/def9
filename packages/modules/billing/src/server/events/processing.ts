import { AppError, defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { syncService } from "../customers/sync.ts"
import { customersModel, eventsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { stripeService } from "../stripe/service.ts"
import { inTurns } from "../turns.ts"

/** Handling events that arrived, for one customer at a time. */
export const processingService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use }) => {
    const events = model(eventsModel)
    const customers = model(customersModel)
    const stripe = use(stripeService)
    const plans = use(plansService)
    const { sync } = use(syncService)

    /** The events that wait, for a customer or, with null, about prices. */
    async function waiting(stripeCustomerId: string | null) {
      const found = await Promise.all(
        (["pending", "failed"] as const).map((status) =>
          events.findMany({
            select: ["id", "stripeCustomerId"],
            where: [
              ["live", stripe.live],
              ["status", status],
              ...(stripeCustomerId
                ? ([["stripeCustomerId", stripeCustomerId]] as const)
                : []),
            ],
            limit: 500,
          })
        )
      )
      return found
        .flat()
        .filter((row) => row.stripeCustomerId === stripeCustomerId)
    }

    /**
     * Handles every event that waits for a customer at once, by copying the
     * customer. Events that arrive meanwhile keep waiting, since the copy may
     * have been made before what they tell.
     */
    async function handle(stripeCustomerId: string | null) {
      const rows = await waiting(stripeCustomerId)
      // One change makes several events, and the first job handled them all.
      if (!rows.length) return
      const mark = (values: {
        status: "done" | "failed"
        problem: string | null
      }) => Promise.all(rows.map(({ id }) => events.update(id, values)))
      try {
        if (stripeCustomerId === null) {
          await plans.refresh()
        } else {
          const [customer] = await customers.findMany({
            select: ["id"],
            where: ["stripeCustomerId", stripeCustomerId],
            limit: 1,
          })
          // The account may have customers this app has nothing to do with.
          if (customer) await sync(customer.id)
        }
      } catch (error) {
        const problem =
          error instanceof AppError
            ? "Stripe didn't answer as expected."
            : "Something went wrong in the app. Its log says what."
        await mark({ status: "failed", problem })
        throw error
      }
      await mark({ status: "done", problem: null })
    }

    const inTurn = inTurns((key) => handle(key || null))
    return {
      process: (stripeCustomerId: string | null) =>
        inTurn(stripeCustomerId ?? ""),
    }
  },
})
