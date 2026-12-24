import { z } from "zod"

import type { PriceProblem } from "../../contract/setup.ts"
import {
  freePlan,
  givesPlan,
  intervals,
  type Interval,
  type Plan,
} from "../../plans.ts"
import { providerPriceSchema, type ProviderPrice } from "../../provider.ts"

/** The configured prices as the provider last described them, by their reference. */
export const catalogSchema = z.object({
  readAt: z.iso.datetime().nullable(),
  prices: z.record(z.string(), providerPriceSchema.nullable()),
})
export type Catalog = z.output<typeof catalogSchema>

export const emptyCatalog: Catalog = { readAt: null, prices: {} }

type Priced = {
  plan: Plan
  interval: Interval
  reference: string
  price: ProviderPrice | null
}

/** Every price in the config, with what the provider says about it. */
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

type Paid = {
  status: string
  priceId: string | null
  productId: string | null
}

/**
 * The plan a subscription pays for. Someone who signed up at an older price
 * of the same product has the plan that product belongs to.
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
