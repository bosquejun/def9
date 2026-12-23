---
"@def9/ui": patch
"@def9/admin-kit": patch
"@def9/admin": patch
"@def9/auth": patch
"@def9/billing": patch
"@def9/organizations": patch
---

An `AdminPage` is now 64rem wide and centered by default, instead of filling the workspace. Pass `width="full"` for content that needs all of it, such as a table with many columns.

Alerts in the admin say how serious they are with a colored line. On a wide admin page, an `AlertAction` now sits at the right of the text.

Fill a whole admin page when there's nothing on it yet. Pass `layout="page"` to `EmptyState` inside an `AdminPage`, and put its buttons in `actions`. For one section of a page, `layout="stacked"` now draws the grid too. Choose the drawing on the puzzle piece with `icon`. The built-in admin pages use it, each with the icon it has in the sidebar, and so does the list of a resource that sets one.

The theme choice and the roles of a new API key use the radio group and checkbox from `@def9/ui` instead of the browser's own.

The Stripe page of the billing admin shows how to connect Stripe step by step, with the next step open and each variable name ready to copy. It uses the new `StepGuide` from `@def9/ui/components/step-guide`, which takes people through a setup with Back and Next.
