import { defineService } from "@def9/core/server"

import billing from "../../index.ts"
import type { Plan } from "../../plans.ts"
import { isOpen, isPaidUp } from "../../provider.ts"
import { customersModel, invoicesModel, subscriptionsModel } from "../models.ts"
import { planName } from "../plans/catalog.ts"
import { providerService } from "../provider.ts"
import { intervalOf } from "./news.ts"
import {
  invoiceFields,
  subscriptionFields,
  type SubscriptionRow,
} from "./rows.ts"
import { syncService } from "./sync.ts"

export const customerFields = [
  "id",
  "ownerId",
  "type",
  "providerCustomerId",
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

/** Our copies of customers in the current mode, and what the provider can do to them. */
export const customerStore = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use }) => {
    const customers = model(customersModel)
    const subscriptions = model(subscriptionsModel)
    const invoices = model(invoicesModel)
    const provider = use(providerService)
    const { sync } = use(syncService)
    type Customer = NonNullable<Awaited<ReturnType<typeof find>>>

    /** Finds a customer by the ID of the organization or person who pays. */
    async function find(ownerId: string) {
      const rows = await customers.findMany({
        select: customerFields,
        where: [["ownerId", ownerId], ...provider.owned],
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

    /** The subscription as the provider has it now, unless it ended. */
    async function openSubscription({ subscriptionId }: Customer) {
      if (!subscriptionId) return null
      const found = await provider.call((client) =>
        client.readSubscription(subscriptionId)
      )
      return found && isOpen(found) ? found : null
    }

    return {
      find,
      subscriptionOf,
      openSubscription,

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

      /** One of a customer's invoices, with fresh links. */
      async invoiceOf(customer: { id: string }, id: string) {
        const invoice = await invoices.findById(id, {
          select: invoiceFields,
          where: ["customerId", customer.id],
        })
        if (!invoice) return null
        const links = await provider.call((client) =>
          client.readInvoiceLinks(id)
        )
        return { ...invoice, ...(links ?? { url: null, pdf: null }) }
      },

      /**
       * Ends every subscription with the period that is paid for, or now. One
       * that isn't paid for always ends now, so nobody is charged for it after
       * they left. False when there is nothing to end.
       */
      async cancel(customer: Customer, when: "period_end" | "now") {
        const { providerCustomerId: customerId } = customer
        if (!customerId) return false
        const payer = { id: customer.ownerId, type: customer.type }
        const canceled = await provider.call((client) =>
          client.cancel({ customerId, payer, when })
        )
        await sync(customer.id)
        return canceled
      },

      /** Keeps a subscription that was set to end. False when it ended. */
      async resume(customer: Customer) {
        const { subscriptionId } = customer
        const resumed =
          subscriptionId !== null &&
          (await provider.call((client) => client.resume(subscriptionId)))
        await sync(customer.id)
        return resumed
      },
    }
  },
})
