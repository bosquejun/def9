import { defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { eventsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { providerService } from "../provider.ts"

type Pagination = { limit: number; cursor?: [string | number, string] }

/** How billing is connected to the provider, and what it sent. */
export const setupService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, options }) => {
    const events = model(eventsModel)
    const provider = use(providerService)
    const plans = use(plansService)

    async function lastFrom(source: "webhook" | "catch_up") {
      const rows = await events.findMany({
        select: ["createdAt"],
        where: [...provider.owned, ["source", source]],
        orderBy: [["createdAt", "desc"]],
        limit: 1,
      })
      return rows.at(0)?.createdAt ?? null
    }

    return {
      mode: () => ({
        canPay: provider.ready,
        testMode: !provider.live,
        provider: provider.about,
      }),

      async get() {
        const [key, lastReceivedAt, lastMissedAt, prices] = await Promise.all([
          provider.checkKey(),
          lastFrom("webhook"),
          lastFrom("catch_up"),
          plans.inspect(),
        ])
        return {
          provider: provider.about,
          key,
          testMode: provider.ready && !provider.live,
          webhook: {
            secret: provider.hearsEvents,
            lastReceivedAt,
            lastMissedAt,
          },
          appUrl: options.appUrl ?? null,
          plans: prices.plans,
          pricesReadAt: prices.readAt,
        }
      },

      listEvents(
        filter: { status?: "pending" | "done" | "failed" },
        pagination: Pagination
      ) {
        return events.findMany({
          select: [
            "id",
            "type",
            "status",
            "source",
            "problem",
            "occurredAt",
            "createdAt",
          ],
          where: [
            ...provider.owned,
            ...(filter.status ? ([["status", filter.status]] as const) : []),
          ],
          orderBy: [["createdAt", "desc"]],
          pagination,
        })
      },
    }
  },
})
