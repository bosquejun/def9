import type Stripe from "stripe"

import type { ProviderClient } from "../provider.ts"
import type { Connection } from "./connection.ts"
import { fingerprint } from "./hash.ts"
import type { StripeOptions } from "./options.ts"

/** Subscribing to a first plan, on Stripe's own payment page. */
export const checkoutCalls = (
  { call }: Connection,
  { automaticTax, taxIds }: StripeOptions
): Pick<ProviderClient, "openCheckout"> => ({
  async openCheckout({ customerId, payer, plan, priceId, ...request }) {
    const metadata = { def9_customer: payer.id, def9_plan: plan }
    const params = {
      mode: "subscription",
      customer: customerId,
      client_reference_id: payer.id,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: request.successUrl,
      cancel_url: request.cancelUrl,
      allow_promotion_codes: request.promotionCodes,
      automatic_tax: { enabled: automaticTax },
      tax_id_collection: { enabled: taxIds },
      // Tax needs an address, and a tax ID the business's name. Stripe only
      // changes those of an existing customer when it is told to.
      ...((automaticTax || taxIds) && {
        customer_update: { address: "auto", name: "auto" },
      }),
      subscription_data: {
        metadata,
        ...(request.trialDays && { trial_period_days: request.trialDays }),
      },
    } satisfies Stripe.Checkout.SessionCreateParams
    const requestPrint = fingerprint(params)

    // Two open pages could both be paid, so only one stays open.
    const { data: recent } = await call((api) =>
      api.checkout.sessions.list({ customer: customerId, limit: 20 })
    )
    const open = recent.filter(({ status }) => status === "open")
    const same = open.find(
      ({ metadata, url }) => url && metadata?.def9_request === requestPrint
    )
    await Promise.all(
      open
        .filter((session) => session !== same)
        .map(({ id }) => call((api) => api.checkout.sessions.expire(id)))
    )
    if (same?.url) return { url: same.url }

    const { url } = await call((api) =>
      api.checkout.sessions.create(
        { ...params, metadata: { ...metadata, def9_request: requestPrint } },
        // Two clicks at once get the same page.
        {
          idempotencyKey: fingerprint([
            "checkout",
            requestPrint,
            recent.at(0)?.id ?? null,
          ]),
        }
      )
    )
    if (!url) throw new Error("Stripe opened a payment page without a link")
    return { url }
  },
})
