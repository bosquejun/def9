import { AppError, defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { limitsOf, type Interval, type Plan } from "../../plans.ts"
import { stateService } from "../state.ts"
import { stripeService } from "../stripe/service.ts"
import {
  catalogSchema,
  emptyCatalog,
  isPriceId,
  pricesOf,
  problemOf,
  toStoredPrice,
  type Catalog,
} from "./catalog.ts"

/** How long to leave Stripe alone after it didn't answer. */
const retryAfterMs = 30_000
/** Stripe looks up this many keys at a time. */
const keysPerRequest = 10

/** The configured plans, with the prices Stripe has for them. */
export const plansService = defineService(billing, {
  lifetime: "module",
  setup: ({ options, use, logger }) => {
    const { plans } = options
    const stripe = use(stripeService)
    const state = use(stateService)
    const name = stripe.live ? "prices.live" : "prices.test"
    const references = plans.flatMap(({ prices }) =>
      Object.values(prices ?? {})
    )
    let reading: Promise<Catalog> | undefined
    let failedAt = -Infinity
    let latest: { catalog: Catalog; at: number } | undefined

    async function readFromStripe(): Promise<Catalog> {
      const keys = references.filter((reference) => !isPriceId(reference))
      const chunks = Array.from(
        { length: Math.ceil(keys.length / keysPerRequest) },
        (_, index) =>
          keys.slice(index * keysPerRequest, (index + 1) * keysPerRequest)
      )
      const [byKey, byId] = await Promise.all([
        Promise.all(
          chunks.map((lookup_keys) =>
            stripe.call((api) => api.prices.list({ lookup_keys, limit: 100 }))
          )
        ),
        Promise.all(
          references
            .filter(isPriceId)
            .map((id) => stripe.find((api) => api.prices.retrieve(id)))
        ),
      ])
      const found = [...byKey.flatMap(({ data }) => data), ...byId]
      const prices = Object.fromEntries(
        references.map((reference) => {
          const price = found.find(
            (price) =>
              price?.id === reference || price?.lookup_key === reference
          )
          return [reference, price ? toStoredPrice(price) : null]
        })
      )
      return { readAt: new Date().toISOString(), prices }
    }

    async function refresh() {
      try {
        const catalog = await readFromStripe()
        await state.write(name, catalog)
        const priced = pricesOf(plans, catalog)
        for (const entry of priced) {
          const problem = problemOf(entry, priced)
          if (!problem) continue
          const { plan, interval, reference } = entry
          logger.warn("A plan can't be sold at one of its prices", {
            plan: plan.id,
            interval,
            reference,
            problem,
          })
        }
        failedAt = -Infinity
        latest = { catalog, at: performance.now() }
        return catalog
      } catch (error) {
        failedAt = performance.now()
        throw error
      }
    }

    /** Reads the prices from Stripe, once for everyone who asks meanwhile. */
    function refreshOnce() {
      reading ??= refresh().finally(() => {
        reading = undefined
      })
      return reading
    }

    /**
     * The stored prices. Asks Stripe only when the config has one that was
     * never read, and does without while Stripe doesn't answer.
     */
    async function read() {
      const startedAt = performance.now()
      const stored = (await state.read(name, catalogSchema)) ?? emptyCatalog
      const complete = references.every((reference) =>
        Object.hasOwn(stored.prices, reference)
      )
      const waiting = performance.now() - failedAt < retryAfterMs
      if (complete || !stripe.ready || waiting) return stored
      // Someone else's answer was stored after this read had begun.
      if (latest && latest.at >= startedAt) return latest.catalog
      try {
        return await refreshOnce()
      } catch (error) {
        if (error instanceof AppError) return stored
        throw error
      }
    }

    /** A plan as anyone sees it, with the prices it can be bought at. */
    function describe(plan: Plan, catalog: Catalog) {
      const priced = pricesOf(plans, catalog)
      return {
        id: plan.id,
        name: plan.name,
        description: plan.description ?? null,
        features: plan.features,
        limits: limitsOf(plans, plan),
        free: !plan.prices,
        trialDays: plan.trialDays ?? null,
        prices: priced.flatMap((entry) => {
          const { interval, price } = entry
          if (entry.plan !== plan || problemOf(entry, priced)) return []
          if (!price || price.amount === null) return []
          return [{ interval, amount: price.amount, currency: price.currency }]
        }),
      }
    }

    return {
      read,
      refresh: refreshOnce,
      describe,

      async list() {
        const catalog = await read()
        return plans.map((plan) => describe(plan, catalog))
      },

      /** Every plan with the prices in the config, and what is wrong with them. */
      async inspect() {
        const catalog = await read()
        const priced = pricesOf(plans, catalog)
        return {
          readAt: catalog.readAt,
          plans: plans.map((plan) => ({
            ...describe(plan, catalog),
            prices: priced
              .filter((entry) => entry.plan === plan)
              .map((entry) => ({
                interval: entry.interval,
                reference: entry.reference,
                priceId: entry.price?.priceId ?? null,
                amount: entry.price?.amount ?? null,
                currency: entry.price?.currency ?? null,
                problem: catalog.readAt ? problemOf(entry, priced) : null,
              })),
          })),
        }
      },

      /** The Stripe price of a plan, if it can be bought for that period. */
      async priceFor(planId: string, interval: Interval) {
        const catalog = await read()
        const priced = pricesOf(plans, catalog)
        const entry = priced.find(
          ({ plan, interval: every }) =>
            plan.id === planId && every === interval
        )
        if (!entry?.price || problemOf(entry, priced)) return null
        return { plan: entry.plan, priceId: entry.price.priceId }
      },

      /** Every product that can be bought, with its prices, for Stripe's portal. */
      async products() {
        const catalog = await read()
        const priced = pricesOf(plans, catalog)
        const products = new Map<string, string[]>()
        for (const entry of priced) {
          if (!entry.price || problemOf(entry, priced)) continue
          const { productId, priceId } = entry.price
          products.set(productId, [...(products.get(productId) ?? []), priceId])
        }
        return [...products].map(([product, prices]) => ({ product, prices }))
      },
    }
  },
})
