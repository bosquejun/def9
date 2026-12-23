# @def9/billing

## 0.1.7

### Patch Changes

- b7d4de3: An `AdminPage` is now 64rem wide and centered by default, instead of filling the workspace. Pass `width="full"` for content that needs all of it, such as a table with many columns.

  Alerts in the admin say how serious they are with a colored line. On a wide admin page, an `AlertAction` now sits at the right of the text.

  Fill a whole admin page when there's nothing on it yet. Pass `layout="page"` to `EmptyState` inside an `AdminPage`, and put its buttons in `actions`. For one section of a page, `layout="stacked"` now draws the grid too. Choose the drawing on the puzzle piece with `icon`. The built-in admin pages use it, each with the icon it has in the sidebar, and so does the list of a resource that sets one.

  The theme choice and the roles of a new API key use the radio group and checkbox from `@def9/ui` instead of the browser's own.

  The Stripe page of the billing admin shows how to connect Stripe step by step, with the next step open and each variable name ready to copy. It uses the new `StepGuide` from `@def9/ui/components/step-guide`, which takes people through a setup with Back and Next.

- Updated dependencies [b7d4de3]
  - @def9/ui@0.1.7
  - @def9/admin-kit@0.1.7
  - @def9/core@0.1.7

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
