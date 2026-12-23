import { AppError, defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { syncService } from "../customers/sync.ts"
import { customersModel, eventsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { providerService } from "../provider.ts"
import { inTurns } from "../turns.ts"

/** Handling events that arrived, for one customer at a time. */
export const processingService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use }) => {
    const events = model(eventsModel)
    const customers = model(customersModel)
    const provider = use(providerService)
    const plans = use(plansService)
    const { sync } = use(syncService)

    /** The events that wait, for a customer or, with null, about prices. */
    async function waiting(providerCustomerId: string | null) {
      const found = await Promise.all(
        (["pending", "failed"] as const).map((status) =>
          events.findMany({
            select: ["id", "providerCustomerId"],
            where: [
              ...provider.owned,
              ["status", status],
              ...(providerCustomerId
                ? ([["providerCustomerId", providerCustomerId]] as const)
                : []),
            ],
            limit: 500,
          })
        )
      )
      return found
        .flat()
        .filter((row) => row.providerCustomerId === providerCustomerId)
    }

    /**
     * Handles every event that waits for a customer at once, by copying the
     * customer. Events that arrive meanwhile keep waiting, since the copy may
     * have been made before what they tell.
     */
    async function handle(providerCustomerId: string | null) {
      const rows = await waiting(providerCustomerId)
      // One change makes several events, and the first job handled them all.
      if (!rows.length) return
      const mark = (values: {
        status: "done" | "failed"
        problem: string | null
      }) => Promise.all(rows.map(({ id }) => events.update(id, values)))
      try {
        if (providerCustomerId === null) {
          await plans.refresh()
        } else {
          // Payers may share a customer, and the account may have customers
          // this app has nothing to do with.
          const payers = await customers.findMany({
            select: ["id"],
            where: [
              ...provider.owned,
              ["providerCustomerId", providerCustomerId],
            ],
          })
          for (const { id } of payers) await sync(id)
        }
      } catch (error) {
        const problem =
          error instanceof AppError
            ? `${provider.name} didn't answer as expected.`
            : "Something went wrong in the app. Its log says what."
        await mark({ status: "failed", problem })
        throw error
      }
      await mark({ status: "done", problem: null })
    }

    const inTurn = inTurns((key) => handle(key || null))
    return {
      process: (providerCustomerId: string | null) =>
        inTurn(providerCustomerId ?? ""),
    }
  },
})
