import { defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { isOpen } from "../../provider.ts"
import { customersModel, invoicesModel, subscriptionsModel } from "../models.ts"
import { plansService } from "../plans/service.ts"
import { providerService } from "../provider.ts"
import { inTurns } from "../turns.ts"
import { invoiceNews, subscriptionNews } from "./news.ts"
import {
  bySubscription,
  invoiceFields,
  isRunning,
  subscriptionFields,
  type InvoiceRow,
  type SubscriptionRow,
} from "./rows.ts"

/** How often to start over when another instance of the app got ahead. */
const tries = 8

const customerFields = [
  "id",
  "ownerId",
  "type",
  "provider",
  "live",
  "providerCustomerId",
  "subscriptionId",
  "version",
] as const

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
 * Copies one customer from the provider. It always reads everything it has now,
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
    const provider = use(providerService)
    const catalogs = use(plansService)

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
      if (!customer?.providerCustomerId) return true
      const { providerCustomerId, live, version } = customer
      const { owner } = provider
      if (customer.provider !== owner.provider || live !== owner.live) {
        return true
      }
      const remote = await provider.call((client) =>
        client.readCustomer({
          customerId: providerCustomerId,
          payer: { id: customer.ownerId, type: customer.type },
        })
      )
      const catalog = await catalogs.read()

      const news = await transaction(async () => {
        const stored = await storedFor(id)
        const before = stored.subscriptions.find(
          (row) => row.id === customer.subscriptionId
        )
        if (remote === "unknown" && live && isRunning(before)) {
          // More likely the key of another account than a customer who left.
          logger.error(
            `${provider.name} doesn't know a customer with a subscription`,
            {
              customer: customer.ownerId,
              providerCustomerId,
            }
          )
          throw appError(
            "PROVIDER_UNAVAILABLE",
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
              name: found.name,
              email: found.email?.toLowerCase() ?? null,
            }
          : { providerCustomerId: null }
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
        const earlier = byId(stored.invoices)
        const owned = { customerId: id, ...owner }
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
          billed.map(({ amountPaid: _, ...row }) => row)
        )
        const who = {
          customerId: customer.ownerId,
          customerType: customer.type,
        }
        return [
          ...subscriptionNews(who, before, after, { plans, catalog }),
          ...invoiceNews(who, earlier, billed, after),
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
          // after this one. Only asking the provider again tells what is the latest.
          if (await attempt(id)) return
        }
        throw new Error("Other changes to this customer kept getting ahead")
      }),
    }
  },
})
