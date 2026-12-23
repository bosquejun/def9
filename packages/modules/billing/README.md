# @def9/billing

Plans, subscriptions and invoices for [Def9](https://def9.dev) apps, paid through [Stripe](https://stripe.com). People pay on Stripe's own pages, so card numbers never reach your app.

With [`@def9/organizations`](https://www.npmjs.com/package/@def9/organizations) installed, each organization has a subscription. Without it, each person does.

It needs [`@def9/auth`](https://www.npmjs.com/package/@def9/auth).

```sh
npx def9 add billing
```

## Use it

```ts
// src/def9.config.ts
import auth from "@def9/auth"
import billing from "@def9/billing"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [
    auth(),
    billing({
      plans: [
        { id: "free", name: "Free", limits: { projects: 1 } },
        {
          id: "pro",
          name: "Pro",
          limits: { projects: 10 },
          // The lookup keys of two prices in your Stripe account.
          prices: { month: "pro_monthly", year: "pro_yearly" },
        },
      ],
    }),
  ],
})
```

It starts without a Stripe key, with everyone on the free plan. Set `DEF9_BILLING_STRIPE_SECRET_KEY` to a test key to try payments.

## Read more

- [Billing guide](https://def9.dev/docs/billing)
- [Plans and limits](https://def9.dev/docs/billing/plans)
- [Connect Stripe](https://def9.dev/docs/billing/stripe)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
