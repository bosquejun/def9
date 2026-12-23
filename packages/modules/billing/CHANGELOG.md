# @def9/billing

## 0.1.6

### Patch Changes

- d6863fc: Let people subscribe to plans and pay through Stripe with the new `@def9/billing` module. Name your plans, their limits and their Stripe prices in the config, and people pay on Stripe's own pages, so card numbers never reach your app. With `organizations()` installed each organization has a subscription, and without it each person does.

  The admin gets a page to choose, switch or cancel a plan and see invoices, and pages for you to follow customers, invoices, prices and Stripe's events. Read a customer's plan and limits in your own code with `getAccount`, and react to payments with events such as `subscriptionStarted` and `paymentFailed`.

  Add it with `npx def9 add billing`.

- Updated dependencies [f76f91d]
- Updated dependencies [ee6c5ca]
- Updated dependencies [bd20c85]
- Updated dependencies [2373db7]
- Updated dependencies [2df0bf7]
- Updated dependencies [69c2488]
- Updated dependencies [91b60b6]
  - @def9/core@0.1.6
  - @def9/ui@0.1.6
  - @def9/admin-kit@0.1.6
