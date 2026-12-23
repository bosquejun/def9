import { defineService } from "@def9/core/server"
import type Stripe from "stripe"
import { z } from "zod"

import billing from "../../index.ts"
import type { Interval } from "../../plans.ts"
import { isPaidUp, toSubscriptionRow } from "../customers/rows.ts"
import { customerStore } from "../customers/store.ts"
import { fingerprint } from "../hash.ts"
import { plansService } from "../plans/service.ts"
import { stateService } from "../state.ts"
import { stripeService } from "../stripe/service.ts"
import type { Payer } from "./payer.ts"
import { withOutcome } from "./return-address.ts"

const storedSchema = z.object({ id: z.string(), fingerprint: z.string() })

type SessionParams = Omit<
  Stripe.BillingPortal.SessionCreateParams,
  "customer" | "configuration"
>

/** Changing a plan, a payment method or billing details, on Stripe's own pages. */
export const portalService = defineService(billing, {
  lifetime: "module",
  setup: ({ use, options, appError }) => {
    const store = use(customerStore)
    const stripe = use(stripeService)
    const plans = use(plansService)
    const state = use(stateService)
    const name = stripe.live ? "portal.live" : "portal.test"

    /** What people can do in the portal, which a new Stripe account leaves open. */
    async function settings() {
      const products = await plans.products()
      return {
        name: "Def9 billing",
        business_profile: {},
        features: {
          customer_update: {
            enabled: true,
            allowed_updates: [
              "name",
              "email",
              "address",
              ...(options.checkout.taxIds ? ["tax_id" as const] : []),
            ],
          },
          invoice_history: { enabled: true },
          payment_method_update: { enabled: true },
          subscription_cancel: { enabled: true, mode: "at_period_end" },
          subscription_update: products.length
            ? {
                enabled: true,
                default_allowed_updates: ["price"],
                products,
                // Whoever switches pays the difference now, and gets credit
                // for what is left of a plan that cost more.
                proration_behavior: "always_invoice",
                trial_update_behavior: "continue_trial",
              }
            : { enabled: false },
        },
      } satisfies Stripe.BillingPortal.ConfigurationCreateParams
    }

    /** Stripe's copy of those settings, made once and changed with the plans. */
    async function configuration({ fresh = false } = {}) {
      const wanted = await settings()
      const print = fingerprint(wanted)
      const stored = fresh ? null : await state.read(name, storedSchema)
      if (stored?.fingerprint === print) return stored.id
      const updated =
        stored &&
        (await stripe.find((api) =>
          api.billingPortal.configurations.update(stored.id, wanted)
        ))
      const { id } =
        updated ??
        (await stripe.call((api) =>
          api.billingPortal.configurations.create(wanted)
        ))
      await state.write(name, { id, fingerprint: print })
      return id
    }

    async function open(customer: string, params: SessionParams) {
      const create = (id: string) =>
        stripe.find((api) =>
          api.billingPortal.sessions.create({
            ...params,
            customer,
            configuration: id,
          })
        )
      const session =
        (await create(await configuration())) ??
        // The stored settings belong to a Stripe account that was used before.
        (await create(await configuration({ fresh: true })))
      if (!session) throw noSubscription()
      return { url: session.url }
    }

    const noSubscription = () =>
      appError("NO_SUBSCRIPTION", "There is no subscription to change.")

    /** Sends someone back when they are done, rather than leaving them there. */
    const backTo = (return_url: string) =>
      ({ type: "redirect", redirect: { return_url } }) as const

    return {
      async open(payer: Payer, page: "home" | "payment_method", back: URL) {
        const customer = await store.find(payer.id)
        if (!customer?.stripeCustomerId) throw noSubscription()
        const done = withOutcome(back, "updated")
        return open(customer.stripeCustomerId, {
          return_url: done,
          ...(page === "payment_method" && {
            flow_data: {
              type: "payment_method_update",
              after_completion: backTo(done),
            },
          }),
        })
      },

      /** A page that shows what a switch costs and asks to confirm it. */
      async change(
        payer: Payer,
        request: { plan: string; interval: Interval; back: URL }
      ) {
        const customer = await store.find(payer.id)
        const current = customer && (await store.openInStripe(customer))
        const item = current?.items.data.at(0)
        if (!customer?.stripeCustomerId || !current || !item) {
          throw noSubscription()
        }
        const price = await plans.priceFor(request.plan, request.interval)
        if (!price) {
          throw appError(
            "PLAN_NOT_AVAILABLE",
            "This plan can't be bought for that period."
          )
        }
        if (item.price.id === price.priceId) {
          throw appError(
            "ALREADY_ON_PLAN",
            "The subscription has this plan already."
          )
        }
        const row = toSubscriptionRow(current)
        if (!isPaidUp(row) || row.endsAt) {
          throw appError(
            "CHANGE_NOT_POSSIBLE",
            "The plan can't change now. Pay what is due first, or keep the subscription if it is set to end."
          )
        }
        return open(customer.stripeCustomerId, {
          return_url: request.back.href,
          flow_data: {
            type: "subscription_update_confirm",
            subscription_update_confirm: {
              subscription: current.id,
              items: [{ id: item.id, price: price.priceId, quantity: 1 }],
            },
            after_completion: backTo(withOutcome(request.back, "changed")),
          },
        })
      },
    }
  },
})
