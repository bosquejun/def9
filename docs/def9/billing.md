# Billing

How `@def9/billing` works inside, for people who change it. [Billing](../../apps/docs/content/docs/%28modules%29/billing/index.mdx) on the documentation site covers using it.

## What it promises

- **Card data never reaches the app.** People pay on Stripe's Checkout and make changes in its customer portal.
- **A caller never names a price.** They send a plan ID and an interval. The price comes from the config.
- **Stripe is the source of truth.** The tables hold copies, and only a sync writes subscriptions and invoices.
- **Test and live never mix.** Every row has `live`, and each query filters on the mode of the key in use.

## Who pays

The customer is the tenant when an app has a tenant provider, and otherwise the person. The module reads `tenant` and never imports the organizations module. The `resolveCustomer` extension point supplies a name and an email for Stripe. The app removes a customer when its organization goes, with a listener. [Links](composition.md#links) may replace the binding later.

## From an event to a plan

1. The webhook checks the signature and its age, the payload format and the mode. It ignores types it doesn't use.
2. It stores the event's ID and type, never the payload, queues a job and answers. A repeat of a handled event changes nothing.
3. The job reads the customer's current subscriptions and invoices from Stripe and stores them in one transaction. Since it copies the present state, the order of events doesn't matter. `customers.version` goes up with each sync, and one that lost the race starts over.
4. It emits `subscriptionStarted`, `subscriptionChanged`, `subscriptionEnded` or an invoice event after the commit.

An hourly job asks Stripe for events the webhook missed and retries failed ones. Handled events are kept for 30 days.

## Which plan applies

`trialing`, `active` and `past_due` give the plan. Every other status gives the free one. A price that isn't in the config matches a plan if it belongs to the same Stripe product, so raising a price doesn't move anyone. With no match, the customer is on the free plan and the admin marks them **Other price**.

## Left out

Prices per member or by usage, coupon management, hiding a plan, and email. Stripe can send its own emails.

## Try it without Stripe

```sh
bun run build --filter=@def9/sample
node scripts/try-billing.mjs
```

The stand-in is in `tests/support/src/stripe`. `bun run check:billing` drives the same app in Chrome. Neither proves anything about a real Stripe account, so run through [Connect Stripe](../../apps/docs/content/docs/%28modules%29/billing/stripe.mdx) with a test key after changing a call to Stripe.
