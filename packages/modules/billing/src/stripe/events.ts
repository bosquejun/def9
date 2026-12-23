import type Stripe from "stripe"

/**
 * The events a webhook endpoint in Stripe should send. Any other is let
 * through unread.
 */
export const stripeEvents: readonly string[] = [
  "customer.deleted",
  "customer.subscription.created",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.updated",
  "customer.updated",
  "invoice.finalized",
  "invoice.marked_uncollectible",
  "invoice.paid",
  "invoice.payment_action_required",
  "invoice.payment_failed",
  "invoice.voided",
  "price.created",
  "price.deleted",
  "price.updated",
] satisfies Stripe.Event.Type[]
