import type Stripe from "stripe"
import { z } from "zod"

import type {
  PaymentProvider,
  ProviderClient,
  ProviderOffer,
} from "../provider.ts"
import type { Connection } from "./connection.ts"
import { fingerprint } from "./hash.ts"
import type { StripeOptions } from "./options.ts"

const storedSchema = z.object({ id: z.string(), fingerprint: z.string() })
/** What the stored settings are called. */
const name = "portal"

type SessionParams = Omit<
  Stripe.BillingPortal.SessionCreateParams,
  "customer" | "configuration"
>
export type Memory = Parameters<PaymentProvider["connect"]>[0]["memory"]

/** Sends someone back when they are done, rather than leaving them there. */
const backTo = (return_url: string) =>
  ({ type: "redirect", redirect: { return_url } }) as const

/** Changing a plan, a payment method or billing details, on Stripe's own pages. */
export function portalCalls(
  { call, find }: Connection,
  { taxIds }: StripeOptions,
  memory: Memory
): Pick<ProviderClient, "openPortal" | "changePlan"> {
  /** What people can do in the portal, which a new Stripe account leaves open. */
  const settings = (products: ProviderOffer[]) =>
    ({
      name: "Def9 billing",
      business_profile: {},
      features: {
        customer_update: {
          enabled: true,
          allowed_updates: [
            "name",
            "email",
            "address",
            ...(taxIds ? ["tax_id" as const] : []),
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
    }) satisfies Stripe.BillingPortal.ConfigurationCreateParams

  /** Stripe's copy of those settings, made once and changed with the plans. */
  async function configuration(
    offers: ProviderOffer[],
    { fresh = false } = {}
  ) {
    const wanted = settings(offers)
    const print = fingerprint(wanted)
    const stored = fresh ? null : await memory.read(name, storedSchema)
    if (stored?.fingerprint === print) return stored.id
    const updated =
      stored &&
      (await find((api) =>
        api.billingPortal.configurations.update(stored.id, wanted)
      ))
    const { id } =
      updated ??
      (await call((api) => api.billingPortal.configurations.create(wanted)))
    await memory.write(name, { id, fingerprint: print })
    return id
  }

  async function open(
    customer: string,
    offers: ProviderOffer[],
    params: SessionParams
  ) {
    const create = (id: string) =>
      find((api) =>
        api.billingPortal.sessions.create({
          ...params,
          customer,
          configuration: id,
        })
      )
    const session =
      (await create(await configuration(offers))) ??
      // The stored settings belong to a Stripe account that was used before.
      (await create(await configuration(offers, { fresh: true })))
    return session && { url: session.url }
  }

  return {
    openPortal: ({ customerId, offers, page, returnUrl }) =>
      open(customerId, offers, {
        return_url: returnUrl,
        ...(page === "payment_method" && {
          flow_data: {
            type: "payment_method_update",
            after_completion: backTo(returnUrl),
          },
        }),
      }),

    async changePlan({ customerId, subscriptionId, priceId, ...request }) {
      const current = await find((api) =>
        api.subscriptions.retrieve(subscriptionId)
      )
      const item = current?.items.data.at(0)
      if (!item) return null
      return open(customerId, request.offers, {
        return_url: request.returnUrl,
        flow_data: {
          type: "subscription_update_confirm",
          subscription_update_confirm: {
            subscription: subscriptionId,
            items: [{ id: item.id, price: priceId, quantity: 1 }],
          },
          after_completion: backTo(request.doneUrl),
        },
      })
    },
  }
}
