import { defineService } from "@def9/core/server"

import billing from "../../index.ts"
import type { Interval } from "../../plans.ts"
import { isPaidUp } from "../../provider.ts"
import { customerStore } from "../customers/store.ts"
import { syncService } from "../customers/sync.ts"
import { plansService } from "../plans/service.ts"
import { providerService } from "../provider.ts"
import type { Payer } from "./payer.ts"
import { withOutcome } from "./return-address.ts"

/** Changing a plan, a payment method or billing details. */
export const changesService = defineService(billing, {
  lifetime: "module",
  setup: ({ use, appError }) => {
    const store = use(customerStore)
    const provider = use(providerService)
    const plans = use(plansService)
    const { sync } = use(syncService)

    const noSubscription = () =>
      appError("NO_SUBSCRIPTION", "There is no subscription to change.")

    return {
      async open(payer: Payer, page: "home" | "payment_method", back: URL) {
        const customer = await store.find(payer.id)
        const customerId = customer?.providerCustomerId
        if (!customerId) throw noSubscription()
        const offers = await plans.offers()
        const opened = await provider.call((client) =>
          client.openPortal({
            customerId,
            payer: { id: payer.id, type: payer.type },
            page,
            offers,
            returnUrl: withOutcome(back, "updated"),
          })
        )
        if (!opened) throw noSubscription()
        return opened
      },

      /** A page that shows what a switch costs, or null once it is done. */
      async change(
        payer: Payer,
        request: { plan: string; interval: Interval; back: URL }
      ) {
        const customer = await store.find(payer.id)
        const current = customer && (await store.openSubscription(customer))
        const customerId = customer?.providerCustomerId
        if (!customerId || !current?.priceId) throw noSubscription()
        const price = await plans.priceFor(request.plan, request.interval)
        if (!price) {
          throw appError(
            "PLAN_NOT_AVAILABLE",
            "This plan can't be bought for that period."
          )
        }
        const { priceId } = price
        if (current.priceId === priceId) {
          throw appError(
            "ALREADY_ON_PLAN",
            "The subscription has this plan already."
          )
        }
        if (!isPaidUp(current) || current.endsAt) {
          throw appError(
            "CHANGE_NOT_POSSIBLE",
            "The plan can't change now. Pay what is due first, or keep the subscription if it is set to end."
          )
        }
        const offers = await plans.offers()
        const changed = await provider.call((client) =>
          client.changePlan({
            customerId,
            payer: { id: payer.id, type: payer.type },
            subscriptionId: current.id,
            priceId,
            offers,
            returnUrl: request.back.href,
            doneUrl: withOutcome(request.back, "changed"),
          })
        )
        if (!changed) throw noSubscription()
        // Without a page to come back from, nobody else asks for the latest.
        if (changed.url === null) await sync(customer.id)
        return changed
      },
    }
  },
})
