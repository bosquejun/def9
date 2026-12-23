import type Stripe from "stripe"
import { z } from "zod"

import type { PriceProblem } from "../../contract/setup.ts"
import { freePlan, intervals, type Interval, type Plan } from "../../plans.ts"

const storedPriceSchema = z.object({
  priceId: z.string(),
  productId: z.string(),
  active: z.boolean(),
  amount: z.int().nullable(),
  currency: z.string(),
  interval: z.string().nullable(),
  intervalCount: z.int(),
  /** Whether everyone pays the same fixed amount every time. */
  fixed: z.boolean(),
})
type StoredPrice = z.output<typeof storedPriceSchema>

/** The configured prices as Stripe last described them, by their reference. */
export const catalogSchema = z.object({
  readAt: z.iso.datetime().nullable(),
  prices: z.record(z.string(), storedPriceSchema.nullable()),
})
export type Catalog = z.output<typeof catalogSchema>

export const emptyCatalog: Catalog = { readAt: null, prices: {} }

/** Whether a price in the config is an ID rather than a lookup key. */
export const isPriceId = (reference: string) => reference.startsWith("price_")

export const idOf = (object: string | { id: string }) =>
  typeof object === "string" ? object : object.id

export function toStoredPrice(price: Stripe.Price): StoredPrice {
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

type Priced = {
  plan: Plan
  interval: Interval
  reference: string
  price: StoredPrice | null
}

/** Every price in the config, with what Stripe says about it. */
export function pricesOf(plans: readonly Plan[], catalog: Catalog): Priced[] {
  return plans.flatMap((plan) =>
    intervals.flatMap((interval) => {
      const reference = plan.prices?.[interval]
      if (!reference) return []
      const price = catalog.prices[reference] ?? null
      return [{ plan, interval, reference, price }]
    })
  )
}

/** Why a configured price can't be sold, or null when it can. */
export function problemOf(
  { plan, interval, price }: Priced,
  all: readonly Priced[]
): z.output<typeof PriceProblem> | null {
  if (!price) return "missing"
  if (!price.active) return "inactive"
  if (price.interval !== interval || price.intervalCount !== 1)
    return "wrong_interval"
  if (!price.fixed) return "not_fixed"
  const shared = all.some(
    (other) => other.plan !== plan && other.price?.productId === price.productId
  )
  return shared ? "shared_product" : null
}

/** Whether a subscription is good for its plan. A late payment gets some time. */
export const givesPlan = (status: string) =>
  status === "trialing" || status === "active" || status === "past_due"

type Paid = {
  status: string
  priceId: string | null
  productId: string | null
}

/**
 * The plan a subscription pays for. Someone who signed up at an older price
 * of the same Stripe product has the plan that product belongs to.
 */
export function planPaidFor(
  plans: readonly Plan[],
  catalog: Catalog,
  { priceId, productId }: Omit<Paid, "status">
) {
  const priced = pricesOf(plans, catalog)
  return (
    priced.find(({ price }) => price && price.priceId === priceId) ??
    priced.find(({ price }) => price && price.productId === productId)
  )?.plan
}

/** What the API says about a plan outside the list of plans. */
export const planName = (plan: Plan | undefined) =>
  plan ? { id: plan.id, name: plan.name } : null

/** The plan that applies to a customer now. */
export function planNow(
  plans: readonly Plan[],
  catalog: Catalog,
  subscription: Paid | null | undefined
) {
  if (!subscription || !givesPlan(subscription.status)) {
    return { plan: freePlan(plans), unknownPrice: false }
  }
  const plan = planPaidFor(plans, catalog, subscription)
  return { plan: plan ?? freePlan(plans), unknownPrice: !plan }
}
