import type { ServiceEvents } from "@def9/core/server"
import type Stripe from "stripe"
import type { z } from "zod"

import billing, { type BillingOptions } from "../../index.ts"
import { intervals } from "../../plans.ts"
import { planPaidFor, type Catalog } from "../plans/catalog.ts"
import { isRunning, type InvoiceRow, type SubscriptionRow } from "./rows.ts"

const { events } = billing.contract
type Events = typeof events
type Emit = ServiceEvents<typeof billing>["emit"]

/** Something the app's listeners should hear about, once it is stored. */
type News = (emit: Emit) => Promise<unknown>

const news =
  <Event extends Events[keyof Events]>(
    event: Event,
    payload: z.input<Event["payload"]>
  ): News =>
  (emit) =>
    emit(event, payload)

type Customer = {
  customerId: string
  customerType: "user" | "organization"
}

/** A period the config can name, or null for another one, such as a week. */
export function intervalOf({
  interval,
  intervalCount,
}: Pick<SubscriptionRow, "interval" | "intervalCount">) {
  if (intervalCount !== 1) return null
  return intervals.find((known) => known === interval) ?? null
}

/** What changed about a customer's subscription. */
export function subscriptionNews(
  customer: Customer,
  before: SubscriptionRow | undefined,
  after: SubscriptionRow | undefined,
  { plans, catalog }: { plans: BillingOptions["plans"]; catalog: Catalog }
): News[] {
  const describe = (subscription: SubscriptionRow) => ({
    planId: planPaidFor(plans, catalog, subscription)?.id ?? null,
    interval: intervalOf(subscription),
  })
  const detail = (subscription: SubscriptionRow) => ({
    ...describe(subscription),
    status: subscription.status,
    endsAt: subscription.endsAt,
  })
  if (!isRunning(after)) {
    if (!isRunning(before)) return []
    return [
      news(events.subscriptionEnded, { ...customer, ...describe(before) }),
    ]
  }
  if (!isRunning(before)) {
    const trialEndsAt = after.status === "trialing" ? after.trialEndsAt : null
    return [
      news(events.subscriptionStarted, {
        ...customer,
        ...describe(after),
        trialEndsAt,
      }),
    ]
  }
  const now = detail(after)
  const previous = detail(before)
  const changed =
    now.planId !== previous.planId ||
    now.interval !== previous.interval ||
    now.status !== previous.status ||
    now.endsAt !== previous.endsAt
  return changed
    ? [news(events.subscriptionChanged, { ...customer, ...now, previous })]
    : []
}

/** Which of a customer's invoices were paid, and which payments failed. */
export function invoiceNews(
  customer: Customer,
  before: ReadonlyMap<string, InvoiceRow>,
  after: readonly InvoiceRow[],
  billed: readonly Stripe.Invoice[],
  subscription: SubscriptionRow | undefined
): News[] {
  // A bank transfer takes days, and its invoice is open and tried meanwhile.
  const late =
    subscription?.status === "past_due" || subscription?.status === "unpaid"
  return after.flatMap((row) => {
    const earlier = before.get(row.id)
    const { id: invoiceId, currency } = row
    if (row.status === "paid" && earlier?.status !== "paid") {
      const amount = billed.find(({ id }) => id === invoiceId)?.amount_paid ?? 0
      // A trial starts with an invoice for nothing.
      if (amount <= 0) return []
      const payload = { ...customer, invoiceId, amount, currency }
      return [news(events.invoicePaid, payload)]
    }
    const tried = row.attempts > (earlier?.attempts ?? 0)
    if (!late || row.status !== "open" || !tried) return []
    return [
      news(events.paymentFailed, {
        ...customer,
        invoiceId,
        amount: row.amountDue,
        currency,
        attempt: row.attempts,
        nextAttemptAt: row.nextAttemptAt,
      }),
    ]
  })
}
