import { defineService } from "@def9/core/server"
import type Stripe from "stripe"

import billing from "../../index.ts"
import { customersModel, invoicesModel, subscriptionsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { stripeService } from "../stripe/service.ts"
import { inTurns } from "../turns.ts"
import { invoiceNews, subscriptionNews } from "./news.ts"
import {
  bySubscription,
  invoiceFields,
  isOpen,
  isRunning,
  subscriptionFields,
  toInvoiceRow,
  toSubscriptionRow,
  type InvoiceRow,
  type SubscriptionRow,
} from "./rows.ts"

/** How often to start over when another instance of the app got ahead. */
const tries = 8

const customerFields = [
  "id",
  "ownerId",
  "type",
  "live",
  "stripeCustomerId",
  "subscriptionId",
  "version",
] as const

/** Everything Stripe has about a customer now. */
type Remote =
  | {
      customer: Stripe.Customer
      subscriptions: SubscriptionRow[]
      invoices: Stripe.Invoice[]
    }
  /** Someone deleted the customer in Stripe, which ends every subscription. */
  | "deleted"
  /** Stripe never had such a customer in this account. */
  | "unknown"

type Table<Row> = {
  create(row: Row): Promise<unknown>
  update(id: string, values: Omit<Row, "id">): Promise<boolean>
}

/** Stores new and changed rows, and leaves the others alone. */
async function store<Row extends { id: string }>(
  table: Table<Row>,
  before: ReadonlyMap<string, Row>,
  after: readonly Row[]
) {
  for (const row of after) {
    const earlier = before.get(row.id)
    if (!earlier) {
      await table.create(row)
      continue
    }
    const { id, ...values } = row
    const names = Object.keys(row) as (keyof Row)[]
    if (names.some((name) => row[name] !== earlier[name])) {
      await table.update(id, values)
    }
  }
}

const byId = <Row extends { id: string }>(rows: readonly Row[]) =>
  new Map(rows.map((row) => [row.id, row]))

/**
 * Copies one customer from Stripe. It always reads everything Stripe has now,
 * so it doesn't matter in which order events arrive, or how often.
 */
export const syncService = defineService(billing, {
  lifetime: "module",
  setup: ({
    model,
    transaction,
    use,
    logger,
    appError,
    options: { plans },
    events,
  }) => {
    const customers = model(customersModel)
    const subscriptions = model(subscriptionsModel)
    const invoices = model(invoicesModel)
    const stripe = use(stripeService)
    const catalogs = use(plansService)

    async function read(id: string): Promise<Remote> {
      const customer = await stripe.find((api) => api.customers.retrieve(id))
      if (!customer) return "unknown"
      if (customer.deleted) return "deleted"
      const [found, billed] = await Promise.all([
        stripe.call((api) =>
          api.subscriptions.list({ customer: id, status: "all", limit: 100 })
        ),
        stripe.call((api) => api.invoices.list({ customer: id, limit: 100 })),
      ])
      return {
        customer,
        subscriptions: found.data.map(toSubscriptionRow),
        invoices: billed.data,
      }
    }

    async function storedFor(customerId: string) {
      const where = ["customerId", customerId] as const
      return {
        subscriptions: await subscriptions.findMany({
          select: subscriptionFields,
          where,
        }),
        invoices: await invoices.findMany({ select: invoiceFields, where }),
      }
    }

    /** Syncs once. False when another instance stored something meanwhile. */
    async function attempt(id: string) {
      const customer = await customers.findById(id, { select: customerFields })
      if (!customer?.stripeCustomerId || customer.live !== stripe.live) {
        return true
      }
      const { stripeCustomerId, live, version } = customer
      const remote = await read(stripeCustomerId)
      const catalog = await catalogs.read()

      const news = await transaction(async () => {
        const stored = await storedFor(id)
        const before = stored.subscriptions.find(
          (row) => row.id === customer.subscriptionId
        )
        if (remote === "unknown" && live && isRunning(before)) {
          // More likely the key of another account than a customer who left.
          logger.error("Stripe doesn't know a customer with a subscription", {
            customer: customer.ownerId,
            stripeCustomerId,
          })
          throw appError(
            "STRIPE_UNAVAILABLE",
            "The payment service didn't answer as expected. Try again soon."
          )
        }
        const now = new Date().toISOString()
        const found = typeof remote === "object" ? remote : null
        const rows =
          found?.subscriptions ??
          stored.subscriptions.map((row) => ({
            ...row,
            status: "canceled" as const,
            endsAt: null,
            endedAt: isOpen(row) ? now : row.endedAt,
          }))
        const after = [...rows].sort(bySubscription).at(0)
        const details = found
          ? {
              name: found.customer.name ?? null,
              email: found.customer.email?.toLowerCase() ?? null,
            }
          : { stripeCustomerId: null }
        const saved = await customers.update(
          id,
          {
            ...details,
            subscriptionId: after?.id ?? null,
            status: after?.status ?? null,
            productId: after?.productId ?? null,
            syncedAt: now,
            version: version + 1,
          },
          { where: ["version", version] }
        )
        if (!saved) return null

        const billed = found?.invoices ?? []
        const invoiceRows = billed
          .map(toInvoiceRow)
          .filter((row) => row !== null)
        const earlier = byId(stored.invoices)
        const owned = { customerId: id, live }
        await store<SubscriptionRow>(
          {
            create: (row) => subscriptions.create({ ...row, ...owned }),
            update: (key, values) => subscriptions.update(key, values),
          },
          byId(stored.subscriptions),
          rows
        )
        await store<InvoiceRow>(
          {
            create: (row) => invoices.create({ ...row, ...owned }),
            update: (key, values) => invoices.update(key, values),
          },
          earlier,
          invoiceRows
        )
        const who = {
          customerId: customer.ownerId,
          customerType: customer.type,
        }
        return [
          ...subscriptionNews(who, before, after, { plans, catalog }),
          ...invoiceNews(who, earlier, invoiceRows, billed, after),
        ]
      })
      if (!news) return false
      for (const tell of news) await tell(events.emit)
      return true
    }

    return {
      /** Brings our copy of a customer up to date, by the row's own ID. */
      sync: inTurns(async (id) => {
        for (let count = 0; count < tries; count++) {
          // Another instance of the app stored an answer that came before or
          // after this one. Only asking Stripe again tells what is the latest.
          if (await attempt(id)) return
        }
        throw new Error("Other changes to this customer kept getting ahead")
      }),
    }
  },
})
