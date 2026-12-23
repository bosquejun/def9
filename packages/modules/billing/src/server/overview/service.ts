import { defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { monthlyAmount } from "./revenue.ts"
import { subscriptionFields } from "../customers/rows.ts"
import { eventsModel, subscriptionsModel } from "../models.ts"
import { planPaidFor } from "../plans/catalog.ts"
import { plansService } from "../plans/service.ts"
import { stripeService } from "../stripe/service.ts"

const open = [
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "paused",
  "incomplete",
] as const
const rowsAtOnce = 500
const mostFailedEvents = 100

/** How billing goes, for the people who run the app. */
export const overviewService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, options }) => {
    const subscriptions = model(subscriptionsModel)
    const events = model(eventsModel)
    const stripe = use(stripeService)
    const plans = use(plansService)

    /** Every subscription that hasn't ended, a batch at a time. */
    async function* openSubscriptions() {
      let after: [string] | undefined
      for (;;) {
        const rows = await subscriptions.findMany({
          select: subscriptionFields,
          where: [
            ["live", stripe.live],
            ["status", [...open]],
          ],
          orderBy: [["id", "asc"]],
          limit: rowsAtOnce,
          after,
        })
        yield* rows
        const last = rows.at(-1)
        if (!last || rows.length < rowsAtOnce) return
        after = [last.id]
      }
    }

    return {
      async get() {
        const catalog = await plans.read()
        const counts = {
          trialing: 0,
          active: 0,
          past_due: 0,
          unpaid: 0,
          paused: 0,
          incomplete: 0,
        }
        const revenue = new Map<string, number>()
        const byPlan = new Map<string | null, number>()
        let ending = 0
        for await (const row of openSubscriptions()) {
          if (row.status === "canceled") continue
          counts[row.status] += 1
          if (row.endsAt) ending += 1
          const plan = planPaidFor(options.plans, catalog, row)?.id ?? null
          byPlan.set(plan, (byPlan.get(plan) ?? 0) + 1)
          if (row.status !== "active" && row.status !== "past_due") continue
          const { currency } = row
          revenue.set(
            currency,
            (revenue.get(currency) ?? 0) + monthlyAmount(row)
          )
        }
        const failed = await events.findMany({
          select: ["id"],
          where: [
            ["live", stripe.live],
            ["status", "failed"],
          ],
          limit: mostFailedEvents,
        })
        const paid = options.plans.filter(({ prices }) => prices)
        return {
          canPay: stripe.ready,
          testMode: stripe.ready && !stripe.live,
          revenue: [...revenue]
            .map(([currency, amount]) => ({
              currency,
              monthly: Math.round(amount),
            }))
            .sort((a, b) => b.monthly - a.monthly),
          subscriptions: counts,
          ending,
          plans: [
            ...paid.map(({ id, name }) => ({
              plan: { id, name },
              subscriptions: byPlan.get(id) ?? 0,
            })),
            ...(byPlan.has(null)
              ? [{ plan: null, subscriptions: byPlan.get(null) ?? 0 }]
              : []),
          ],
          failedEvents: failed.length,
        }
      },
    }
  },
})
