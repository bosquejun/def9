import type Stripe from "stripe"

import { InvoiceStatus, subscriptionStatuses } from "../contract/schemas.ts"
import type {
  ProviderCustomer,
  ProviderPrice,
  ProviderSubscription,
} from "../provider.ts"
import { fromUnix } from "./time.ts"

const idOf = (object: string | { id: string }) =>
  typeof object === "string" ? object : object.id

export function toPrice(price: Stripe.Price): ProviderPrice {
  return {
    priceId: price.id,
    productId: idOf(price.product),
    active: price.active,
    amount: price.unit_amount,
    currency: price.currency.toUpperCase(),
    interval: price.recurring?.interval ?? null,
    intervalCount: price.recurring?.interval_count ?? 1,
    fixed:
      price.billing_scheme === "per_unit" &&
      price.unit_amount !== null &&
      price.recurring?.usage_type === "licensed",
  }
}

/**
 * Stripe's status, or the closest one this module knows. A first payment that
 * never came is over before it began, and a status that Stripe adds later
 * gives no plan until this module knows it.
 */
function statusOf(status: string) {
  if (status === "incomplete_expired") return "canceled"
  return subscriptionStatuses.find((known) => known === status) ?? "paused"
}

export function toSubscription(
  subscription: Stripe.Subscription
): ProviderSubscription {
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

/** Nothing for a draft, which the customer has not been given yet. */
export function toInvoices(
  invoice: Stripe.Invoice
): ProviderCustomer["invoices"] {
  const status = InvoiceStatus.options.find((known) => known === invoice.status)
  if (!status) return []
  const { finalized_at, paid_at } = invoice.status_transitions
  const due = status === "open" || status === "uncollectible"
  return [
    {
      id: invoice.id,
      number: invoice.number,
      status,
      total: invoice.total,
      amountDue: due ? invoice.amount_remaining : 0,
      amountPaid: invoice.amount_paid,
      currency: invoice.currency.toUpperCase(),
      issuedAt: fromUnix(finalized_at ?? invoice.created),
      dueAt: fromUnix(invoice.due_date),
      paidAt: fromUnix(paid_at),
      nextAttemptAt:
        status === "open" ? fromUnix(invoice.next_payment_attempt) : null,
      attempts: invoice.attempt_count,
    },
  ]
}
