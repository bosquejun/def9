# @def9/admin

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
  - @def9/client@0.1.7
  - @def9/core@0.1.7

## 0.1.6

### Patch Changes

- Updated dependencies [f76f91d]
- Updated dependencies [ee6c5ca]
- Updated dependencies [bd20c85]
- Updated dependencies [2373db7]
- Updated dependencies [2df0bf7]
- Updated dependencies [69c2488]
- Updated dependencies [91b60b6]
  - @def9/core@0.1.6
  - @def9/client@0.1.6
  - @def9/ui@0.1.6
  - @def9/admin-kit@0.1.6

## 0.1.5

### Patch Changes

- b414905: Use `def9 ui add` to copy React blocks and templates into your project. Review changes with `def9 ui diff` and apply updates to unedited files with `def9 ui update`, which also adds the blocks a newer template needs. The CLI bundles the registry for its own release.

  Generate editable resource screens from a local module’s admin configuration, eject individual routes and check for changed contract fields with `def9 ui check`.

  Configure admin branding, choose an installed module to render the signed-in layout and add sidebar widgets.

- Updated dependencies [893c8da]
- Updated dependencies [44ef482]
- Updated dependencies [6c4b150]
- Updated dependencies [e989a54]
- Updated dependencies [fe93558]
- Updated dependencies [834bf5e]
- Updated dependencies [b414905]
  - @def9/core@0.1.5
  - @def9/ui@0.1.5
  - @def9/admin-kit@0.1.5
  - @def9/client@0.1.5

## 0.1.4

### Patch Changes

- c44b482: An organization's Members and Invites pages load while `npm run dev` runs. They said "This didn't load", as did any admin screen that uses the contract of another module you installed from npm. An admin you built with `npm run build` was not affected.

  Every module's screens now also share one copy of `@def9/core`, even if the app has another version of it installed.

- 22bbb46: `http://localhost:39490/admin` opens the admin while `npm run dev` runs. It ended on a 404 unless you typed a slash at the end, and so did `http://localhost:39491/admin`. Both now work at any `path` you give the admin, and keep the query string. An admin you built with `npm run build` was not affected.
- Updated dependencies [3883bb3]
- Updated dependencies [50df68e]
- Updated dependencies [afe4a83]
  - @def9/core@0.1.4
  - @def9/admin-kit@0.1.4
  - @def9/client@0.1.4
  - @def9/ui@0.1.4

## 0.1.3

### Patch Changes

- @def9/admin-kit@0.1.3
  - @def9/client@0.1.3
  - @def9/core@0.1.3
  - @def9/ui@0.1.3

## 0.1.2

### Patch Changes

- 2a913c4: The admin is easier to use with a keyboard. Focus no longer disappears when you save, remove a row, close a bar or open a page: it moves to the next row, the previous control or the page's title, on your own modules' screens too. Focus is now clear on red buttons and tab panels. Buttons that repeat in a list say which row they act on, and errors under a field are announced.

  With reduced motion turned on, loading placeholders stay still. They used to flash.

  Saving a role's permissions keeps your filter and open sections.

- Updated dependencies [53337f5]
- Updated dependencies [0e1209b]
- Updated dependencies [1f1e72b]
- Updated dependencies [2a913c4]
  - @def9/core@0.1.2
  - @def9/admin-kit@0.1.2
  - @def9/ui@0.1.2
  - @def9/client@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [d7486e9]
  - @def9/core@0.1.1
  - @def9/admin-kit@0.1.1
  - @def9/client@0.1.1
  - @def9/ui@0.1.1

## 0.1.0

### Patch Changes

- Updated dependencies [4407c34]
  - def9@0.1.0
  - @def9/admin-kit@0.1.0
  - @def9/client@0.1.0
  - @def9/ui@0.1.0
