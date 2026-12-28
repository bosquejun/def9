import {
  defineService,
  GapFailedError,
  UniqueConflictError,
} from "@def9/core/server"

import billing from "../../index.ts"
import type { Interval } from "../../plans.ts"
import { isOpen } from "../../provider.ts"
import { customerStore } from "../customers/store.ts"
import { syncService } from "../customers/sync.ts"
import { customersModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { providerService } from "../provider.ts"
import type { Payer } from "./payer.ts"
import { withOutcome } from "./return-address.ts"

const { resolveCustomer } = billing.contract.gaps

/** The same customer, now that the provider is known to have it. */
function withId<Customer extends { providerCustomerId: string | null }>(
  customer: Customer
) {
  const { providerCustomerId } = customer
  if (providerCustomerId) return { ...customer, providerCustomerId }
  throw new Error("Expected a customer with the provider's ID")
}

/** Subscribing to a first plan, on the provider's own payment page. */
export const checkoutService = defineService(billing, {
  setup: ({ model, use, options, appError, logger }) => {
    const customers = model(customersModel)
    const store = use(customerStore)
    const provider = use(providerService)
    const plans = use(plansService)
    const { sync } = use(syncService)

    /** The name and address for receipts, which a payment shouldn't fail for. */
    async function detailsOf({ id, type, user }: Payer) {
      try {
        return await use(resolveCustomer)({ id, type, user })
      } catch (error) {
        if (!(error instanceof GapFailedError)) throw error
        logger.warn(`A customer has no name in ${provider.name}`, {
          customer: id,
          err: error,
        })
        return { name: null, email: null }
      }
    }

    /** The payer's customer at the provider, made the first time they pay. */
    async function customerFor(payer: Payer) {
      const existing = await store.find(payer.id)
      if (existing?.providerCustomerId) {
        await sync(existing.id)
        const current = await store.find(payer.id)
        // Someone may have deleted the customer there.
        if (current?.providerCustomerId) return withId(current)
      }
      const { name, email } = await detailsOf(payer)
      const before = await store.find(payer.id)
      // Another request may have made one while the name was looked up.
      if (before?.providerCustomerId) return withId(before)
      const providerCustomerId = await provider.call((client) =>
        client.createCustomer({
          payer: { id: payer.id, type: payer.type },
          name,
          email,
          attempt: before?.version ?? null,
        })
      )
      const values = {
        providerCustomerId,
        name,
        email: email?.toLowerCase() ?? null,
      }
      if (before) {
        await customers.update(before.id, values, {
          where: ["version", before.version],
        })
      } else {
        try {
          await customers.create({
            ...values,
            ownerId: payer.id,
            type: payer.type,
            ...provider.owner,
            subscriptionId: null,
            status: null,
            productId: null,
            version: 0,
            syncedAt: null,
          })
        } catch (error) {
          if (!(error instanceof UniqueConflictError)) throw error
        }
      }
      const customer = await store.find(payer.id)
      if (!customer) {
        throw new Error("Expected the customer that was just stored")
      }
      return withId(customer)
    }

    return {
      /** The address of a payment page for a plan. */
      async start(
        payer: Payer,
        request: { plan: string; interval: Interval; back: URL }
      ) {
        const { interval, back } = request
        const price = await plans.priceFor(request.plan, interval)
        if (!price) {
          throw appError(
            "PLAN_NOT_AVAILABLE",
            "This plan can't be bought for that period."
          )
        }
        const customer = await customerFor(payer)
        const held = await store.subscriptionsOf(customer)
        if (held.some(isOpen)) {
          throw appError(
            "ALREADY_SUBSCRIBED",
            "There is a subscription already. Change its plan instead."
          )
        }
        const { plan, priceId } = price
        return provider.call((client) =>
          client.openCheckout({
            customerId: customer.providerCustomerId,
            payer: { id: payer.id, type: payer.type },
            plan: plan.id,
            priceId,
            // Only for the first subscription, or trials would never end.
            trialDays: held.length ? null : (plan.trialDays ?? null),
            promotionCodes: options.checkout.promotionCodes,
            builtInReturn:
              !!options.returnPages &&
              back.pathname === "/billing/return" &&
              !back.hash,
            successUrl: withOutcome(back, "subscribed"),
            cancelUrl: withOutcome(back, "canceled"),
          })
        )
      },
    }
  },
})
