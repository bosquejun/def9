import type Stripe from "stripe"

import type { ProviderClient } from "../provider.ts"
import type { Connection } from "./connection.ts"
import { fingerprint } from "./hash.ts"
import type { StripeOptions } from "./options.ts"

/** Subscribing to a first plan, on Stripe's own payment page. */
export const checkoutCalls = (
  { call, find }: Connection,
  { automaticTax, taxIds, managedPayments }: StripeOptions
): Pick<ProviderClient, "openCheckout" | "readCheckout"> => ({
  async readCheckout(id, customerId, payerId) {
    if (!/^cs_[a-zA-Z0-9_]+$/.test(id)) return "unverified"
    const session = await find((api) =>
      api.checkout.sessions.retrieve(id, {
        expand: ["invoice", "subscription"],
      })
    )
    if (
      !session ||
      session.customer !== customerId ||
      session.client_reference_id !== payerId ||
      session.mode !== "subscription"
    )
      return "unverified"
    const { invoice, subscription } = session
    if (session.status === "complete") {
      if (
        session.payment_status === "paid" &&
        (session.amount_total ?? 0) > 0 &&
        typeof invoice === "object" &&
        invoice?.status === "paid" &&
        invoice.amount_paid > 0
      )
        return "paid"
      if (
        typeof subscription === "object" &&
        subscription?.status === "trialing"
      )
        return "trial"
      if (
        session.payment_status === "no_payment_required" ||
        session.payment_status === "paid"
      )
        return "completed"
    }
    if (
      typeof invoice === "object" &&
      invoice?.status === "open" &&
      invoice.attempt_count > 0 &&
      invoice.amount_remaining > 0 &&
      typeof subscription === "object" &&
      subscription?.status === "past_due"
    )
      return "failed"
    return "pending"
  },
  async openCheckout({ customerId, payer, plan, priceId, ...request }) {
    const metadata = { def9_customer: payer.id, def9_plan: plan }
    const params = {
      mode: "subscription",
      customer: customerId,
      client_reference_id: payer.id,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: request.builtInReturn
        ? request.successUrl + "&checkout_id={CHECKOUT_SESSION_ID}"
        : request.successUrl,
      cancel_url: request.cancelUrl,
      allow_promotion_codes: request.promotionCodes,
      ...(managedPayments === false && {
        managed_payments: { enabled: false },
      }),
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
