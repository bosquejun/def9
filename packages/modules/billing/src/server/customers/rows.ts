import type Stripe from "stripe"
import type { z } from "zod"

import { InvoiceStatus, subscriptionStatuses } from "../../contract/schemas.ts"
import type { invoicesModel, subscriptionsModel } from "../models.ts"
import { idOf } from "../plans/catalog.ts"
import { fromUnix } from "../time.ts"

type Stored<Model extends { schema: z.ZodObject }> = Omit<
  z.output<Model["schema"]>,
  "createdAt" | "updatedAt" | "customerId" | "live"
>
export type SubscriptionRow = Stored<typeof subscriptionsModel>
export type InvoiceRow = Stored<typeof invoicesModel>

export const subscriptionFields = [
  "id",
  "status",
  "priceId",
  "productId",
  "interval",
  "intervalCount",
  "amount",
  "currency",
  "startedAt",
  "trialEndsAt",
  "periodEndsAt",
  "endsAt",
  "endedAt",
] as const satisfies readonly (keyof SubscriptionRow)[]

export const invoiceFields = [
  "id",
  "number",
  "status",
  "total",
  "amountDue",
  "currency",
  "issuedAt",
  "dueAt",
  "paidAt",
  "nextAttemptAt",
  "attempts",
] as const satisfies readonly (keyof InvoiceRow)[]

/**
 * Stripe's status, or the closest one this module knows. A first payment that
 * never came is over before it began, and a status that Stripe adds later
 * gives no plan until this module knows it.
 */
function statusOf(status: string) {
  if (status === "incomplete_expired") return "canceled"
  return subscriptionStatuses.find((known) => known === status) ?? "paused"
}

export function toSubscriptionRow(
  subscription: Stripe.Subscription
): SubscriptionRow {
  const item = subscription.items.data.at(0)
  const price = item?.price
  const status = statusOf(subscription.status)
  const periodEndsAt = fromUnix(item?.current_period_end)
  const { unit_amount } = price ?? {}
  return {
    id: subscription.id,
    status,
    priceId: price?.id ?? null,
    productId: price ? idOf(price.product) : null,
    interval: price?.recurring?.interval ?? null,
    intervalCount: price?.recurring?.interval_count ?? 1,
    amount:
      typeof unit_amount === "number"
        ? unit_amount * (item?.quantity ?? 1)
        : null,
    currency: subscription.currency.toUpperCase(),
    startedAt: fromUnix(subscription.start_date),
    trialEndsAt: fromUnix(subscription.trial_end),
    periodEndsAt,
    endsAt:
      status === "canceled"
        ? null
        : (fromUnix(subscription.cancel_at) ??
          (subscription.cancel_at_period_end ? periodEndsAt : null)),
    // One that never began has no end either.
    endedAt:
      subscription.status === "incomplete_expired"
        ? null
        : fromUnix(subscription.ended_at),
  }
}

/** Null for a draft, which the customer has not been given yet. */
export function toInvoiceRow(invoice: Stripe.Invoice): InvoiceRow | null {
  const status = InvoiceStatus.options.find((known) => known === invoice.status)
  if (!status) return null
  const { finalized_at, paid_at } = invoice.status_transitions
  const due = status === "open" || status === "uncollectible"
  return {
    id: invoice.id,
    number: invoice.number,
    status,
    total: invoice.total,
    amountDue: due ? invoice.amount_remaining : 0,
    currency: invoice.currency.toUpperCase(),
    issuedAt: fromUnix(finalized_at ?? invoice.created),
    dueAt: fromUnix(invoice.due_date),
    paidAt: fromUnix(paid_at),
    nextAttemptAt:
      status === "open" ? fromUnix(invoice.next_payment_attempt) : null,
    attempts: invoice.attempt_count,
  }
}

const running = ["trialing", "active", "past_due", "unpaid", "paused"]

/** Whether a subscription has begun and not ended, paid for or not. */
export function isRunning<Row extends { status: string }>(
  subscription: Row | undefined
): subscription is Row {
  return subscription !== undefined && running.includes(subscription.status)
}

/** The states of a subscription that still counts. */
export const openStatuses = [
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "paused",
  "incomplete",
] as const

/** Whether a subscription still counts, so nobody can start a second one. */
export const isOpen = (subscription: { status: string }) =>
  subscription.status !== "canceled"

/** Whether the current period is paid for, or free as a trial. */
export const isPaidUp = (subscription: { status: string }) =>
  subscription.status === "active" || subscription.status === "trialing"

const order: Record<SubscriptionRow["status"], number> = {
  active: 0,
  trialing: 0,
  past_due: 0,
  unpaid: 1,
  paused: 1,
  incomplete: 2,
  canceled: 3,
}

/** Puts the subscription that decides the plan first, and then the latest. */
export function bySubscription(
  a: Pick<SubscriptionRow, "status" | "startedAt">,
  b: Pick<SubscriptionRow, "status" | "startedAt">
) {
  return (
    order[a.status] - order[b.status] || b.startedAt.localeCompare(a.startedAt)
  )
}
