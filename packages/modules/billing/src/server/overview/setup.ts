import { defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { eventsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { stripeService } from "../stripe/service.ts"

type Pagination = { limit: number; cursor?: [string | number, string] }

/** How billing is connected to Stripe, and what Stripe sent. */
export const setupService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, options }) => {
    const events = model(eventsModel)
    const stripe = use(stripeService)
    const plans = use(plansService)

    async function lastFrom(source: "webhook" | "catch_up") {
      const rows = await events.findMany({
        select: ["createdAt"],
        where: [
          ["live", stripe.live],
          ["source", source],
        ],
        orderBy: [["createdAt", "desc"]],
        limit: 1,
      })
      return rows.at(0)?.createdAt ?? null
    }

    return {
      mode: () => ({ canPay: stripe.ready, testMode: !stripe.live }),

      async get() {
        const [key, lastReceivedAt, lastMissedAt, prices] = await Promise.all([
          stripe.checkKey(),
          lastFrom("webhook"),
          lastFrom("catch_up"),
          plans.inspect(),
        ])
        return {
          key,
          testMode: stripe.ready && !stripe.live,
          webhook: {
            secret: options.stripe.webhookSecret !== undefined,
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
            ["live", stripe.live],
            ...(filter.status ? ([["status", filter.status]] as const) : []),
          ],
          orderBy: [["createdAt", "desc"]],
          pagination,
        })
      },
    }
  },
})
