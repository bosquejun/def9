---
"@def9/billing": patch
---

Billing is no longer tied to Stripe. Stripe is still the only provider, and
`billing()` uses it as before, but its settings and some names have moved:

- **Config:** pass Stripe's settings to `stripe()` from `@def9/billing/stripe`,
  as in `billing({ provider: stripe({ automaticTax: true }) })`. This replaces
  the `stripe` option, `checkout.automaticTax` and `checkout.taxIds`. The
  environment variables stay the same.
- **Webhook:** change the address of your endpoint in Stripe to
  `/api/v1/billing/webhooks/payments`. Until you do, the app learns about
  changes once an hour.
- **Admin:** the Stripe screen is now called Connection.
- **API:** `receiveStripeEvent` is now `receiveEvent`, the error
  `STRIPE_UNAVAILABLE` is `PROVIDER_UNAVAILABLE`, `SNAPSHOT_REQUIRED` is
  `EVENT_NOT_READABLE`, and a customer's `stripeCustomerId` is
  `providerCustomerId`. The address that `changePlan` returns can be `null`.

What is stored about customers, subscriptions and invoices moves to the new
tables when the app starts.
