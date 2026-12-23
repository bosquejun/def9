import { defineService } from "@def9/core/server"
import type Stripe from "stripe"

import billing from "../../index.ts"
import type { Plan } from "../../plans.ts"
import { customersModel, invoicesModel, subscriptionsModel } from "../models.ts"
import { planName } from "../plans/catalog.ts"
import { stripeService } from "../stripe/service.ts"
import { intervalOf } from "./news.ts"
import {
  invoiceFields,
  isOpen,
  isPaidUp,
  subscriptionFields,
  toSubscriptionRow,
  type SubscriptionRow,
} from "./rows.ts"
import { syncService } from "./sync.ts"

export const customerFields = [
  "id",
  "ownerId",
  "type",
  "stripeCustomerId",
  "name",
  "email",
  "subscriptionId",
  "version",
  "syncedAt",
  "createdAt",
] as const

/** A subscription as the API reports it, with the plan it pays for. */
export function describeSubscription(
  row: SubscriptionRow,
  plan: Plan | undefined
) {
  const { status, amount, currency, periodEndsAt, endsAt } = row
  return {
    plan: planName(plan),
    status,
    interval: intervalOf(row),
    amount,
    currency,
    trialEndsAt: status === "trialing" ? row.trialEndsAt : null,
    periodEndsAt,
    endsAt,
    cancelsAtOnce: !isPaidUp(row),
  }
}

/** Our copies of customers in the current mode, and what Stripe can do to them. */
export const customerStore = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use }) => {
    const customers = model(customersModel)
    const subscriptions = model(subscriptionsModel)
    const invoices = model(invoicesModel)
    const stripe = use(stripeService)
    const { sync } = use(syncService)
    type Customer = NonNullable<Awaited<ReturnType<typeof find>>>

    /** Finds a customer by the ID of the organization or person who pays. */
    async function find(ownerId: string) {
      const rows = await customers.findMany({
        select: customerFields,
        where: [
          ["ownerId", ownerId],
          ["live", stripe.live],
        ],
        limit: 1,
      })
      return rows.at(0)
    }

    /** The subscription that decides a customer's plan, or the last one. */
    async function subscriptionOf(customer: Customer | undefined) {
      if (!customer?.subscriptionId) return null
      return subscriptions.findById(customer.subscriptionId, {
        select: subscriptionFields,
      })
    }

    /** The subscription as Stripe has it now, unless it ended. */
    async function openInStripe(
      customer: Customer
    ): Promise<Stripe.Subscription | null> {
      const { subscriptionId } = customer
      if (!subscriptionId) return null
      const found = await stripe.find((api) =>
        api.subscriptions.retrieve(subscriptionId)
      )
      return found && isOpen(toSubscriptionRow(found)) ? found : null
    }

    /** Closes payment pages someone may have open, so nobody pays there later. */
    async function closePages(stripeCustomerId: string) {
      const pages = await stripe.find((api) =>
        api.checkout.sessions.list({
          customer: stripeCustomerId,
          status: "open",
          limit: 100,
        })
      )
      await Promise.all(
        (pages?.data ?? []).map(({ id }) =>
          stripe.call((api) => api.checkout.sessions.expire(id))
        )
      )
    }

    return {
      find,
      subscriptionOf,
      openInStripe,

      /** Every subscription a customer had, in no particular order. */
      subscriptionsOf(customer: Customer) {
        return subscriptions.findMany({
          select: subscriptionFields,
          where: ["customerId", customer.id],
        })
      },

      /** The payment that failed and is still due, if there is one. */
      async paymentDue(customer: Customer, subscription: SubscriptionRow) {
        const { status } = subscription
        if (status === "canceled" || isPaidUp(subscription)) return null
        const rows = await invoices.findMany({
          select: invoiceFields,
          where: [
            ["customerId", customer.id],
            ["status", "open"],
          ],
          orderBy: [["issuedAt", "desc"]],
          limit: 1,
        })
        const invoice = rows.at(0)
        if (!invoice) return null
        const { id: invoiceId, amountDue, currency, nextAttemptAt } = invoice
        return { invoiceId, amountDue, currency, nextAttemptAt }
      },

      /** One of a customer's invoices, with fresh links from Stripe. */
      async invoiceOf(customer: { id: string }, id: string) {
        const invoice = await invoices.findById(id, {
          select: invoiceFields,
          where: ["customerId", customer.id],
        })
        if (!invoice) return null
        const found = await stripe.find((api) => api.invoices.retrieve(id))
        return {
          ...invoice,
          url: found?.hosted_invoice_url ?? null,
          pdf: found?.invoice_pdf ?? null,
        }
      },

      /**
       * Ends every subscription with the period that is paid for, or now. One
       * that isn't paid for always ends now, so nobody is charged for it after
       * they left. False when there is nothing to end.
       */
      async cancel(customer: Customer, when: "period_end" | "now") {
        const { stripeCustomerId } = customer
        if (!stripeCustomerId) return false
        if (when === "now") await closePages(stripeCustomerId)
        const found = await stripe.find((api) =>
          // Without a status, Stripe lists the ones that haven't ended.
          api.subscriptions.list({ customer: stripeCustomerId, limit: 100 })
        )
        const open = (found?.data ?? []).filter((subscription) =>
          isOpen(toSubscriptionRow(subscription))
        )
        await Promise.all(
          open.map((subscription) => {
            const { id } = subscription
            const row = toSubscriptionRow(subscription)
            if (when === "now" || !isPaidUp(row)) {
              return stripe.find((api) => api.subscriptions.cancel(id))
            }
            // It may be set to end already, even sooner than its period.
            if (row.endsAt) return
            return stripe.find((api) =>
              api.subscriptions.update(id, { cancel_at_period_end: true })
            )
          })
        )
        await sync(customer.id)
        return open.length > 0
      },

      /** Keeps a subscription that was set to end. False when it ended. */
      async resume(customer: Customer) {
        const found = await openInStripe(customer)
        if (found?.cancel_at_period_end) {
          await stripe.call((api) =>
            api.subscriptions.update(found.id, { cancel_at_period_end: false })
          )
        } else if (found?.cancel_at) {
          await stripe.call((api) =>
            api.subscriptions.update(found.id, { cancel_at: "" })
          )
        }
        await sync(customer.id)
        return found !== null
      },
    }
  },
})
