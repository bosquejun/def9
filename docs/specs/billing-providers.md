# Billing providers

Design decision accepted on 24 December 2026. Billing stops being tied to Stripe: its contract, tables and config name no provider, and everything that talks to Stripe sits behind one interface. Stripe stays the only provider that ships. See [Results](#results).

Billing's first release, 0.1.7, came out the day before, so its names could still change at almost no cost to anyone.

## Config

```ts
import billing from "@def9/billing"
import { stripe } from "@def9/billing/stripe"

billing({
  plans,
  provider: stripe({ automaticTax: true }),
})
```

| Area                      | Decision                                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where the provider goes   | An option of the module, like auth's `strategies`. One app has one provider.                                                                                                    |
| Default                   | `stripe()`, so `billing()` works as it is.                                                                                                                                      |
| Stripe's options          | `secretKey`, `webhookSecret` and `apiUrl` move from `stripe` to `stripe()`. So do `automaticTax` and `taxIds` from `checkout`, because a merchant of record handles tax itself. |
| `checkout.promotionCodes` | Stays in billing, since other providers have codes too.                                                                                                                         |
| Environment               | `DEF9_BILLING_STRIPE_*` keep their names. They are Stripe's.                                                                                                                    |
| Package                   | An entry of `@def9/billing`, so there is nothing more to install. The value is light. Stripe's library loads the first time billing calls it.                                   |

It isn't an extension point, because those can only be called from context services, and billing reads customers in jobs.

## Who does what

Billing keeps plans and limits, who pays, the stored copies, events, jobs, permissions, the check of return addresses and the admin.

A provider answers these, in the shapes of [`provider.ts`](../../packages/modules/billing/src/provider.ts):

| Call                                   | Purpose                                                           |
| -------------------------------------- | ----------------------------------------------------------------- |
| `checkKey`                             | Whether the provider accepts the key                              |
| `readPrices`                           | What the references in the config cost                            |
| `createCustomer`                       | Makes a customer, or finds the one it has for an email address    |
| `readCustomer`                         | Everything one payer has now: details, subscriptions and invoices |
| `readSubscription`, `readInvoiceLinks` | One subscription as it is now, and fresh links to an invoice      |
| `openCheckout`, `openPortal`           | The address of a page                                             |
| `changePlan`                           | The address of a page that confirms it, or null when it is done   |
| `cancel`, `resume`                     | End a payer's subscriptions, or keep one that was set to end      |
| `readEvent`, `listEvents`              | One signed event, and the ones the webhook missed                 |

The value itself says whether it has a key, whether that is a live one, and whether it can hear events. A provider throws `ProviderError`, and billing turns that into an error of its contract, so what a provider's service says never reaches a caller. The one text of a provider that people see is how to fix an event it sent in the wrong format.

The interface isn't exported. Stripe alone can't show whether it is right.

## What was Stripe's habit

- **One customer per payer.** Stripe makes as many customers as it is asked to. Paddle and Polar have one per email address, so two organizations that the same person subscribed would share it. The provider's customer ID is no longer unique in our table, a provider gets the payer with each call that needs to tell them apart, and an event about a customer updates everyone who shares it.
- **A page for each plan change.** Paddle's portal can't switch plans. `changePlan` returns `url: null` when the change is done already.

## Names

| Before                                   | After                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------- |
| `receiveStripeEvent`, `/webhooks/stripe` | `receiveEvent`, `/webhooks/payments`                                   |
| `STRIPE_UNAVAILABLE`                     | `PROVIDER_UNAVAILABLE`                                                 |
| `SNAPSHOT_REQUIRED`                      | `EVENT_NOT_READABLE`                                                   |
| `StripeEvent`                            | `ProviderEvent`                                                        |
| `stripeCustomerId`                       | `providerCustomerId`, with `providerUrl` for its page in the dashboard |
| The admin's Stripe page, `/stripe`       | Connection, `/connection`                                              |

`getAccount`, `getMode` and `getSetup` return `provider`, with an ID and a name to show people.

Whoever set up a webhook endpoint in Stripe has to change its address. Until then the hourly check finds the events.

## Storage

Customers, subscriptions, invoices and events get a `provider` column, and each query filters on it next to `live`. A migration fills in `stripe` and keeps every row. The names in `billing__state` start with the provider and the mode.

SQLite can't drop a unique column, so the migration makes the three linked tables again and copies their rows.

## Left out

- A second provider, and publishing the interface. That also needs two changes in the core: environment variables that a provider declares, and webhook headers that it picks.
- A preview of what a plan change costs, for providers without a page for it.
- Two providers in one app.
- Moving subscribers from one provider to another.

## Evidence required

1. Every billing and security test passes against the stand-in for Stripe, on SQLite and Postgres.
2. The same module runs on a second provider that isn't Stripe, with one customer for two payers and plan changes without a page.
3. The migration keeps the customers, subscriptions, invoices, events and state of an app on 0.1.7, on SQLite and Postgres.
4. Outside `src/stripe` and `src/admin/stripe`, no file of the module imports Stripe's library.

## Results

Built on 24 December 2026. All four pieces of evidence hold, on SQLite and on Postgres.

| Evidence | Test                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | The [billing](../../packages/modules/billing/tests) and [security](../../tests/security/tests) suites, and `check:billing` in Chrome                                                  |
| 2        | [Billing on Till](../../packages/modules/billing/tests/provider.test.ts), a provider that exists only in the tests. Two people share a customer, and a plan changes without a page.   |
| 3        | [An upgrade from 0.1.7](../../packages/modules/billing/tests/providers-migration.test.ts). It makes the old tables with the old migrations, and compares every row after the new one. |
| 4        | The last test in the file for Till reads the module's imports                                                                                                                         |

Nothing here ran against a real Stripe account.
