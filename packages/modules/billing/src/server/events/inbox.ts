import { defineService, UniqueConflictError } from "@def9/core/server"

import billing from "../../index.ts"
import type { ProviderEvent } from "../../provider.ts"
import { eventsModel } from "../models.ts"
import { providerService } from "../provider.ts"
import { processJob } from "./jobs.ts"

/** Takes note of what the provider says, and leaves the work for later. */
export const inboxService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, jobs, appError }) => {
    const events = model(eventsModel)
    const provider = use(providerService)

    /**
     * Stores an event and queues the work. True for one that is new here.
     * A provider repeats an event until it is accepted, so a repeat of one that
     * was handled changes nothing.
     */
    async function accept(
      event: ProviderEvent,
      source: "webhook" | "catch_up"
    ) {
      const { customerId: providerCustomerId, ...facts } = event
      let isNew = true
      try {
        await events.create({
          ...facts,
          provider: provider.owner.provider,
          providerCustomerId,
          status: "pending",
          source,
          problem: null,
        })
      } catch (error) {
        if (!(error instanceof UniqueConflictError)) throw error
        isNew = false
        const earlier = await events.findById(event.id, { select: ["status"] })
        if (earlier?.status === "done") return false
      }
      await jobs.enqueue(processJob, { providerCustomerId })
      return isNew
    }

    return {
      accept,

      async receive(body: string, headers: Record<string, string | undefined>) {
        const event = await provider.readEvent(body, headers)
        // The provider sent it, but it's about something billing doesn't use.
        if (!event) return
        if (event.live !== provider.live) {
          throw appError(
            "WRONG_MODE",
            "This event is from the other mode. Use the test endpoint with a test key, and the live one with a live key."
          )
        }
        await accept(event, "webhook")
      },

      /** Handles an event again now. False when there is no such event. */
      async retry(id: string) {
        const event = await events.findById(id, {
          select: ["providerCustomerId"],
          where: provider.owned,
        })
        if (!event) return false
        await events.update(id, { status: "pending", problem: null })
        const { providerCustomerId } = event
        await jobs.enqueue(processJob, { providerCustomerId })
        return true
      },
    }
  },
})
