import type { ProviderInvoice, ProviderSubscription } from "../../provider.ts"

export type SubscriptionRow = ProviderSubscription
export type InvoiceRow = ProviderInvoice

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
