import {
  defineService,
  ExtensionFailedError,
  UniqueConflictError,
} from "@def9/core/server"
import type Stripe from "stripe"

import billing from "../../index.ts"
import type { Interval } from "../../plans.ts"
import { isOpen } from "../customers/rows.ts"
import { customerStore } from "../customers/store.ts"
import { syncService } from "../customers/sync.ts"
import { fingerprint } from "../hash.ts"
import { customersModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { stripeService } from "../stripe/service.ts"
import type { Payer } from "./payer.ts"
import { withOutcome } from "./return-address.ts"

const { resolveCustomer } = billing.contract.extensionPoints

/** Subscribing to a first plan, on Stripe's own payment page. */
export const checkoutService = defineService(billing, {
  setup: ({ model, use, options, appError, logger }) => {
    const customers = model(customersModel)
    const store = use(customerStore)
    const stripe = use(stripeService)
    const plans = use(plansService)
    const { sync } = use(syncService)

    /** The name and address for receipts, which a payment shouldn't fail for. */
    async function detailsOf({ id, type, user }: Payer) {
      try {
        return await use(resolveCustomer)({ id, type, user })
      } catch (error) {
        if (!(error instanceof ExtensionFailedError)) throw error
        logger.warn("A customer has no name in Stripe", {
          customer: id,
          err: error,
        })
        return { name: null, email: null }
      }
    }

    /** The payer's customer in Stripe, made the first time they pay. */
    async function customerFor(payer: Payer) {
      const existing = await store.find(payer.id)
      if (existing?.stripeCustomerId) {
        await sync(existing.id)
        const current = await store.find(payer.id)
        // Someone may have deleted the customer in Stripe.
        if (current?.stripeCustomerId) return current
      }
      const { name, email } = await detailsOf(payer)
      const details = {
        name: name ?? undefined,
        email: email ?? undefined,
        metadata: { def9_customer: payer.id, def9_type: payer.type },
      }
      const before = await store.find(payer.id)
      // Another request may have made one while the name was looked up.
      if (before?.stripeCustomerId) return before
      // Two requests at once ask for the same customer, so Stripe makes one.
      const idempotencyKey = fingerprint([
        "customer",
        details,
        before?.version ?? null,
      ])
      const { id: stripeCustomerId } = await stripe.call((api) =>
        api.customers.create(details, { idempotencyKey })
      )
      const values = {
        stripeCustomerId,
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
            live: stripe.live,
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
      if (!customer?.stripeCustomerId) {
        throw new Error("Expected the customer that was just stored")
      }
      return customer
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
        const { promotionCodes, automaticTax, taxIds } = options.checkout
        const metadata = { def9_customer: payer.id, def9_plan: plan.id }
        const params = {
          mode: "subscription",
          customer: customer.stripeCustomerId ?? undefined,
          client_reference_id: payer.id,
          line_items: [{ price: priceId, quantity: 1 }],
          success_url: withOutcome(back, "subscribed"),
          cancel_url: withOutcome(back, "canceled"),
          allow_promotion_codes: promotionCodes,
          automatic_tax: { enabled: automaticTax },
          tax_id_collection: { enabled: taxIds },
          // Tax needs an address, and a tax ID the business's name. Stripe only
          // changes those of an existing customer when it is told to.
          ...((automaticTax || taxIds) && {
            customer_update: { address: "auto", name: "auto" },
          }),
          subscription_data: {
            metadata,
            // Only for the first subscription, or trials would never end.
            ...(plan.trialDays &&
              !held.length && { trial_period_days: plan.trialDays }),
          },
        } satisfies Stripe.Checkout.SessionCreateParams
        const requestPrint = fingerprint(params)

        // Two open pages could both be paid, so only one stays open.
        const { data: recent } = await stripe.call((api) =>
          api.checkout.sessions.list({
            customer: customer.stripeCustomerId ?? undefined,
            limit: 20,
          })
        )
        const open = recent.filter(({ status }) => status === "open")
        const same = open.find(
          ({ metadata, url }) => url && metadata?.def9_request === requestPrint
        )
        await Promise.all(
          open
            .filter((session) => session !== same)
            .map(({ id }) =>
              stripe.call((api) => api.checkout.sessions.expire(id))
            )
        )
        if (same?.url) return { url: same.url }

        const { url } = await stripe.call((api) =>
          api.checkout.sessions.create(
            {
              ...params,
              metadata: { ...metadata, def9_request: requestPrint },
            },
            // Two clicks at once get the same page.
            {
              idempotencyKey: fingerprint([
                "checkout",
                requestPrint,
                recent.at(0)?.id ?? null,
              ]),
            }
          )
        )
        if (!url) throw new Error("Stripe opened a payment page without a link")
        return { url }
      },
    }
  },
})
