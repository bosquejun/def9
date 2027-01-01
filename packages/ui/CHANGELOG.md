# @def9/ui

## 0.11.0

No changes in this release.

## 0.10.0

No changes in this release.

## 0.9.0

### Minor Changes

- d749d6d: People can sign in with Clerk: `auth({ signInWith: [clerk()] })` accepts Clerk's tokens from your frontend and gives each person an account here, with roles of their own. With an OAuth application at Clerk, the admin also gets a **Continue with Clerk** button. `jwt()` accepts tokens from any other service that issues JWTs, such as Auth0 or Supabase. `ProviderMark` draws Clerk's logo.

## 0.8.0

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

No changes in this release.

## 0.5.0

No changes in this release.

## 0.4.0

No changes in this release.

## 0.3.0

### Patch Changes

- ffbc796: People can sign in with Google and GitHub. Turn it on with `auth({ signInWith: [google(), github()] })` and set each one's client ID and secret. The admin's sign-in page then has a button for both. A page of your own can use `startProviderSignIn` and `session.finishProviderSignIn()`. See [Google and GitHub](https://def9.dev/docs/auth/google-and-github).

  In the admin's settings, **Password** is now **Sign-in methods**, where people also connect and disconnect accounts. **Its address changed** from `/settings/auth/password` to `/settings/auth/sign-in-methods`.

  A user may now have no password, and sets a first one with `setPassword`. Auth adds a migration, which runs when the app starts. **If your app owns auth's tables** (`migrations: "app"`), create `auth__identities` in a migration of your own.

  - `account.pages` in `defineAdmin()` adds pages that anyone can open to the admin, for a module that supplies its sign-in.
  - `ProviderMark` in `@def9/ui` draws Google's and GitHub's logos.
  - Short messages in the corner of the built admin, such as billing's after a payment, look right again. The admin's own security policy blocked their styles.

## 0.2.2

No changes in this release.

## 0.2.1

### Patch Changes

- 2321cfb: The Def9 logo, wordmark and loader are now blue in light mode, where they were black, and stay white in dark mode. Favicons are blue.

## 0.2.0

### Patch Changes

- 6cd0c13: On the admin sign-in page, the module pieces float in turn starting with auth, then organizations, admin and your module.
- 6e61c22: The admin's password fields, at sign-in, first setup and password change, have a button that shows or hides what you typed. `LabelledInput` takes an `end` slot for a control inside the input.
- 41936c4: Search the admin from one dialog, opened with ⌘K or Ctrl+K. It finds pages, actions and records. Modules add their own with `search` in `defineAdmin()`, and nav items take `keywords`.

  Models and resources can declare `search`, the text fields `findMany({ search })` looks in, ignoring case and accents. Auth, organizations, billing and feedback now do, so their list operations take a `search` input. Billing's matches part of a name or email.

  Each of those modules adds a migration, and Def9 fills the new column for existing rows when the app starts. **If your app owns a module's tables** (`migrations: "app"`), add a nullable `searchText` text column to them in a migration of your own. A database adapter of your own must handle the `contains` and `missing` read options.

- 5b2cdd7: Admin pages now show a skeleton of their own layout while their data loads, and the logo only while their code does. To do the same in your screens, use `AdminPageSkeleton` from `@def9/admin-kit`, and `SkeletonText`, `SkeletonButton`, `SkeletonField` and `SkeletonGroup` from `@def9/ui/components/skeleton`.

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
