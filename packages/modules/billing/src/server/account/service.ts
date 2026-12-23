import { defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { limitsOf } from "../../plans.ts"
import { invoiceFields, isOpen } from "../customers/rows.ts"
import { customerStore, describeSubscription } from "../customers/store.ts"
import { syncService } from "../customers/sync.ts"
import { invoicesModel } from "../models.ts"
import { planName, planNow, planPaidFor } from "../plans/catalog.ts"
import { plansService } from "../plans/service.ts"
import { stripeService } from "../stripe/service.ts"
import type { Payer } from "./payer.ts"
import { returnAddress } from "./return-address.ts"

type Pagination = { limit: number; cursor?: [string | number, string] }

/** What one organization or person is subscribed to, and may do about it. */
export const accountService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, options, appError, logger }) => {
    const invoices = model(invoicesModel)
    const store = use(customerStore)
    const stripe = use(stripeService)
    const plans = use(plansService)
    const { sync } = use(syncService)

    async function get(payer: Payer) {
      const [catalog, customer] = await Promise.all([
        plans.read(),
        store.find(payer.id),
      ])
      const latest = await store.subscriptionOf(customer)
      const current = latest && isOpen(latest) ? latest : null
      const { plan } = planNow(options.plans, catalog, current)
      const endedAt = current ? null : latest?.endedAt
      return {
        customer: { id: payer.id, type: payer.type },
        plan: plan ? plans.describe(plan, catalog) : null,
        limits: limitsOf(options.plans, plan),
        subscription:
          current &&
          describeSubscription(
            current,
            planPaidFor(options.plans, catalog, current)
          ),
        ended:
          latest && endedAt
            ? {
                plan: planName(planPaidFor(options.plans, catalog, latest)),
                endedAt,
              }
            : null,
        payment:
          customer && current && payer.canManage
            ? await store.paymentDue(customer, current)
            : null,
        trialAvailable: !latest,
        canManage: payer.canManage,
        canPay: stripe.ready,
        testMode: stripe.ready && !stripe.live,
      }
    }

    function requireManager({ canManage }: Payer) {
      if (canManage) return
      throw appError(
        "MANAGE_REQUIRED",
        "You need permission to manage this organization's billing."
      )
    }

    async function subscribed(payer: Payer) {
      requireManager(payer)
      const customer = await store.find(payer.id)
      if (customer?.stripeCustomerId) return customer
      throw appError("NO_SUBSCRIPTION", "There is no subscription to change.")
    }

    return {
      get,
      requireManager,

      /** Checks who asks and where they go after, before Stripe hears of it. */
      goingTo(payer: Payer, returnTo: string | undefined) {
        requireManager(payer)
        const { appUrl, returnOrigins } = options
        const live = stripe.live
        const back = returnAddress(returnTo, { appUrl, returnOrigins, live })
        if (back) return back
        logger.warn(
          "Stripe can't send people back to an address that billing() doesn't list. Set appUrl, or add its origin to returnOrigins.",
          { returnTo, appUrl }
        )
        throw appError(
          "RETURN_NOT_ALLOWED",
          "Stripe can't send people back to this address, because the billing module's config doesn't list it."
        )
      },

      async refresh(payer: Payer) {
        requireManager(payer)
        const customer = await store.find(payer.id)
        if (customer && stripe.ready) await sync(customer.id)
        return get(payer)
      },

      async cancel(payer: Payer) {
        const customer = await subscribed(payer)
        if (!(await store.cancel(customer, "period_end"))) {
          throw appError(
            "NO_SUBSCRIPTION",
            "There is no subscription to change."
          )
        }
        return get(payer)
      },

      async resume(payer: Payer) {
        const customer = await subscribed(payer)
        if (!(await store.resume(customer))) {
          throw appError(
            "NO_SUBSCRIPTION",
            "There is no subscription to change."
          )
        }
        return get(payer)
      },

      async listInvoices(payer: Payer, pagination: Pagination) {
        requireManager(payer)
        const customer = await store.find(payer.id)
        return invoices.findMany({
          select: invoiceFields,
          // Someone who never paid has no row, and no invoices.
          where: ["customerId", customer?.id ?? ""],
          orderBy: [["issuedAt", "desc"]],
          pagination,
        })
      },

      async getInvoice(payer: Payer, id: string) {
        requireManager(payer)
        const customer = await store.find(payer.id)
        const invoice = customer && (await store.invoiceOf(customer, id))
        if (invoice) return invoice
        throw appError("INVOICE_NOT_FOUND", "No invoice has this ID.")
      },
    }
  },
})
