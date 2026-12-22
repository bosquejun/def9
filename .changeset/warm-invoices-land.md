---
"@def9/billing": patch
"@def9/cli": patch
---

Let people subscribe to plans and pay through Stripe with the new `@def9/billing` module. Name your plans, their limits and their Stripe prices in the config, and people pay on Stripe's own pages, so card numbers never reach your app. With `organizations()` installed each organization has a subscription, and without it each person does.

The admin gets a page to choose, switch or cancel a plan and see invoices, and pages for you to follow customers, invoices, prices and Stripe's events. Read a customer's plan and limits in your own code with `getAccount`, and react to payments with events such as `subscriptionStarted` and `paymentFailed`.

Add it with `npx def9 add billing`.
