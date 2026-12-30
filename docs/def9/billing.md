# Billing

How `@def9/billing` works inside, for people who change it. [Billing](../../apps/docs/content/docs/%28modules%29/billing/index.mdx) on the documentation site covers using it.

See the [single-tenant customer billing plan](../specs/single-tenant-billing.md) for the proposed sample frontend.

## What it promises

- **Card data never reaches the app.** People pay and make changes on the provider's own pages, such as Stripe's Checkout and customer portal.
- **A caller never names a price.** They send a plan ID and an interval. The price comes from the config.
- **The provider is the source of truth.** The tables hold copies, and only a sync writes subscriptions and invoices.
- **Test and live never mix.** Every row has `provider` and `live`, and each query filters on the provider and the mode in use.

## The provider

Everything that talks to Stripe is in `src/stripe` and `src/admin/stripe`, behind the interface in `src/provider.ts`. The rest of the module asks for present facts and for pages to open, and names no provider. `src/server/provider.ts` is the one place that calls it.

- **The provider** knows prices, customers, pages and signatures. It throws a `ProviderError`, without anyone's data in it.
- **Billing** decides who may do what, which plan applies, where people come back to and what gets stored.

Stripe is the only one that ships, and the interface isn't exported yet. `tests/support/till.ts` is a second one that works differently on purpose: payers can share a customer, and a plan changes without a page. [Billing providers](../specs/billing-providers.md) has the decisions.

## Who pays

The customer is the tenant when an app has a tenant provider, and otherwise the person. The module reads `tenant` and never imports the organizations module. Through the `resolveCustomer` [gap](composition.md#gaps-and-bindings), the app supplies a name and an email for the provider. The app ends a customer's subscription when its organization or person goes, with a listener for `organizationRemoved` or `userRemoved`. [Links](composition.md#links) may replace the binding later.

## From an event to a plan

1. The webhook checks the signature and its age, the payload format and the mode. It ignores types it doesn't use.
2. It stores the event's ID and type, never the payload, queues a job and answers. A repeat of a handled event changes nothing.
3. The job reads the customer's current subscriptions and invoices from the provider and stores them in one transaction. Since it copies the present state, the order of events doesn't matter. `customers.version` goes up with each sync, and one that lost the race starts over.
4. It emits `subscriptionStarted`, `subscriptionChanged`, `subscriptionEnded` or an invoice event after the commit.

An hourly job asks the provider for events the webhook missed and retries failed ones. Handled events are kept for 30 days.

## Which plan applies

`trialing`, `active` and `past_due` give the plan. Every other status gives the free one. A price that isn't in the config matches a plan if it belongs to the same product, so raising a price doesn't move anyone. With no match, the customer is on the free plan and the admin marks them **Other price**.

## Left out

Prices per member or by usage, coupon management, hiding a plan, and email. Stripe can send its own emails.

## Try it without Stripe

```sh
bun run build --filter=@def9/sample
node scripts/try-billing.mjs
```

The stand-in is in `tests/support/src/stripe`. `bun run check:billing` drives the same app in Chrome. Neither proves anything about a real Stripe account, so run through [Connect Stripe](../../apps/docs/content/docs/%28modules%29/billing/stripe.mdx) with a test key after changing a call to Stripe.
