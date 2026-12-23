import { defineService, Page } from "@def9/core/server"

import type { subscriptionStatuses } from "../../contract/schemas.ts"
import billing from "../../index.ts"
import { limitsOf } from "../../plans.ts"
import { customersModel, invoicesModel, subscriptionsModel } from "../models.ts"
import {
  planName,
  planNow,
  planPaidFor,
  type Catalog,
} from "../plans/catalog.ts"
import { plansService } from "../plans/service.ts"
import { stripeService } from "../stripe/service.ts"
import {
  bySubscription,
  invoiceFields,
  subscriptionFields,
  type InvoiceRow,
  type SubscriptionRow,
} from "./rows.ts"
import { customerFields, customerStore, describeSubscription } from "./store.ts"
import { syncService } from "./sync.ts"

type Pagination = { limit: number; cursor?: [string | number, string] }
type Status = (typeof subscriptionStatuses)[number]
type InvoiceStatus = InvoiceRow["status"]

/** Every customer, for the people who run the app. */
export const customersService = defineService(billing, {
  lifetime: "module",
  setup: ({ model, use, options, appError }) => {
    const customers = model(customersModel)
    const subscriptions = model(subscriptionsModel)
    const invoices = model(invoicesModel)
    const store = use(customerStore)
    const stripe = use(stripeService)
    const plans = use(plansService)
    const { sync } = use(syncService)
    type Customer = NonNullable<Awaited<ReturnType<typeof store.find>>>

    function summarize(
      customer: Customer,
      latest: SubscriptionRow | null | undefined,
      catalog: Catalog
    ) {
      const { plan, unknownPrice } = planNow(options.plans, catalog, latest)
      return {
        id: customer.ownerId,
        type: customer.type,
        name: customer.name,
        email: customer.email,
        plan: planName(plan),
        subscription: latest
          ? describeSubscription(
              latest,
              planPaidFor(options.plans, catalog, latest)
            )
          : null,
        unknownPrice,
        createdAt: customer.createdAt,
      }
    }

    async function find(id: string) {
      const customer = await store.find(id)
      if (customer) return customer
      throw appError("CUSTOMER_NOT_FOUND", "No customer has this ID.")
    }

    async function get(id: string) {
      const customer = await find(id)
      const [catalog, rows] = await Promise.all([
        plans.read(),
        store.subscriptionsOf(customer),
      ])
      const sorted = [...rows].sort(bySubscription)
      const latest = sorted.at(0)
      const { plan } = planNow(options.plans, catalog, latest)
      return {
        ...summarize(customer, latest, catalog),
        limits: limitsOf(options.plans, plan),
        payment: latest ? await store.paymentDue(customer, latest) : null,
        subscriptions: sorted.map((row) => ({
          ...describeSubscription(
            row,
            planPaidFor(options.plans, catalog, row)
          ),
          id: row.id,
          startedAt: row.startedAt,
          endedAt: row.endedAt,
        })),
        stripeCustomerId: customer.stripeCustomerId,
        syncedAt: customer.syncedAt,
        testMode: !stripe.live,
      }
    }

    /** What to look for: a whole email address, or an ID here or in Stripe. */
    function matching(search: string) {
      if (search.includes("@")) return ["email", search.toLowerCase()] as const
      return search.startsWith("cus_")
        ? (["stripeCustomerId", search] as const)
        : (["ownerId", search] as const)
    }

    return {
      get,

      async list(
        filter: { status?: Status; search?: string },
        pagination: Pagination
      ) {
        const { data, pagination: next } = await customers.findMany({
          select: customerFields,
          where: [
            ["live", stripe.live],
            ...(filter.status ? ([["status", filter.status]] as const) : []),
            ...(filter.search ? [matching(filter.search)] : []),
          ],
          orderBy: [["createdAt", "desc"]],
          pagination,
        })
        const ids = data.flatMap(({ subscriptionId }) =>
          subscriptionId ? [subscriptionId] : []
        )
        const [catalog, rows] = await Promise.all([
          plans.read(),
          ids.length
            ? subscriptions.findMany({
                select: subscriptionFields,
                where: ["id", ids],
              })
            : [],
        ])
        const latest = new Map(rows.map((row) => [row.id, row]))
        return new Page(
          data.map((row) =>
            summarize(row, latest.get(row.subscriptionId ?? ""), catalog)
          ),
          next
        )
      },

      async refresh(id: string) {
        const customer = await find(id)
        await sync(customer.id)
        return get(id)
      },

      async cancel(id: string, when: "period_end" | "now") {
        const customer = await store.find(id)
        const canceled = customer ? await store.cancel(customer, when) : false
        return { id, canceled }
      },

      async resume(id: string) {
        const customer = await find(id)
        if (await store.resume(customer)) return get(id)
        throw appError("NO_SUBSCRIPTION", "There is no subscription to change.")
      },

      async listInvoices(
        filter: { status?: InvoiceStatus; customerId?: string },
        pagination: Pagination
      ) {
        const customer = filter.customerId
          ? await store.find(filter.customerId)
          : undefined
        const { data, pagination: next } = await invoices.findMany({
          select: [...invoiceFields, "customerId"],
          where: [
            ["live", stripe.live],
            ...(filter.status ? ([["status", filter.status]] as const) : []),
            ...(filter.customerId
              ? ([["customerId", customer?.id ?? ""]] as const)
              : []),
          ],
          orderBy: [["issuedAt", "desc"]],
          pagination,
        })
        const ids = [...new Set(data.map((row) => row.customerId))]
        const owners = ids.length
          ? await customers.findMany({
              select: customerFields,
              where: ["id", ids],
            })
          : []
        const rows = data.map(({ customerId, ...invoice }) => {
          const owner = owners.find((row) => row.id === customerId)
          if (!owner) throw new Error(`Invoice ${invoice.id} has no customer`)
          const { ownerId, name, email } = owner
          return { ...invoice, customer: { id: ownerId, name, email } }
        })
        return new Page(rows, next)
      },

      async getInvoice(id: string) {
        const row = await invoices.findById(id, {
          select: ["customerId"],
          where: ["live", stripe.live],
        })
        const invoice =
          row && (await store.invoiceOf({ id: row.customerId }, id))
        if (invoice) return invoice
        throw appError("INVOICE_NOT_FOUND", "No invoice has this ID.")
      },
    }
  },
})
