# @def9/ui

## 0.1.7

### Patch Changes

- b7d4de3: An `AdminPage` is now 64rem wide and centered by default, instead of filling the workspace. Pass `width="full"` for content that needs all of it, such as a table with many columns.

  Alerts in the admin say how serious they are with a colored line. On a wide admin page, an `AlertAction` now sits at the right of the text.

  Fill a whole admin page when there's nothing on it yet. Pass `layout="page"` to `EmptyState` inside an `AdminPage`, and put its buttons in `actions`. For one section of a page, `layout="stacked"` now draws the grid too. Choose the drawing on the puzzle piece with `icon`. The built-in admin pages use it, each with the icon it has in the sidebar, and so does the list of a resource that sets one.

  The theme choice and the roles of a new API key use the radio group and checkbox from `@def9/ui` instead of the browser's own.

  The Stripe page of the billing admin shows how to connect Stripe step by step, with the next step open and each variable name ready to copy. It uses the new `StepGuide` from `@def9/ui/components/step-guide`, which takes people through a setup with Back and Next.

## 0.1.6

### Patch Changes

- 2373db7: Links that look like buttons, styled with `buttonVariants()`, keep the border and size of their variant. A button inside an alert keeps its own color instead of the alert's.

## 0.1.5

### Patch Changes

- e989a54: Use the new `severity` prop on `Alert` for info, success, warning and error messages with a slim inset color indicator and screen reader labels. Existing alert variants still work. Alert dialogs blur the dimmed backdrop where supported.

  `EmptyState` now draws a missing block and accepts a heading, an icon and a stacked layout. Skeletons use a subtle blue sweep. Both respect reduced motion. Form controls, menus and tables also have clearer focus and selection states.

  Switches have wider pill-shaped thumbs in both sizes. Avatar group counts now match the initials beside them. Toasts and alerts share the same inset colors and omit leading icons by default.

## 0.1.4

No changes in this release.

## 0.1.3

No changes in this release.

## 0.1.2

### Patch Changes

- 2a913c4: The admin is easier to use with a keyboard. Focus no longer disappears when you save, remove a row, close a bar or open a page: it moves to the next row, the previous control or the page's title, on your own modules' screens too. Focus is now clear on red buttons and tab panels. Buttons that repeat in a list say which row they act on, and errors under a field are announced.

  With reduced motion turned on, loading placeholders stay still. They used to flash.

  Saving a role's permissions keeps your filter and open sections.

## 0.1.1

No changes in this release.

## 0.1.0

No changes in this release.
