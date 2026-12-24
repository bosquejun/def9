import { AppError, defineService } from "@def9/core/server"

import billing from "../../index.ts"
import { limitsOf, type Interval, type Plan } from "../../plans.ts"
import { stateService } from "../state.ts"
import { providerService } from "../provider.ts"
import {
  catalogSchema,
  emptyCatalog,
  pricesOf,
  problemOf,
  type Catalog,
} from "./catalog.ts"

/** How long to leave the provider alone after it didn't answer. */
const retryAfterMs = 30_000

/** The configured plans, with the prices the provider has for them. */
export const plansService = defineService(billing, {
  lifetime: "module",
  setup: ({ options, use, logger }) => {
    const { plans } = options
    const provider = use(providerService)
    const state = use(stateService)
    const references = plans.flatMap(({ prices }) =>
      Object.values(prices ?? {})
    )
    let reading: Promise<Catalog> | undefined
    let failedAt = -Infinity
    let latest: { catalog: Catalog; at: number } | undefined

    async function readPrices(): Promise<Catalog> {
      const prices = await provider.call((client) =>
        client.readPrices(references)
      )
      return { readAt: new Date().toISOString(), prices }
    }

    async function refresh() {
      try {
        const catalog = await readPrices()
        await state.write("prices", catalog)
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

    /** Reads the prices again, once for everyone who asks meanwhile. */
    function refreshOnce() {
      reading ??= refresh().finally(() => {
        reading = undefined
      })
      return reading
    }

    /**
     * The stored prices. Asks the provider only when the config has one that was
     * never read, and does without while the provider doesn't answer.
     */
    async function read() {
      const startedAt = performance.now()
      const stored = (await state.read("prices", catalogSchema)) ?? emptyCatalog
      const complete = references.every((reference) =>
        Object.hasOwn(stored.prices, reference)
      )
      const waiting = performance.now() - failedAt < retryAfterMs
      if (complete || !provider.ready || waiting) return stored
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

      /** The price of a plan, if it can be bought for that period. */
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

      /** Every product that can be bought, with its prices, for a page that switches plans. */
      async offers() {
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
