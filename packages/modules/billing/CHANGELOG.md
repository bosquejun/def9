# @def9/billing

## 0.11.0

### Patch Changes

- @def9/admin-kit@0.11.0
  - @def9/core@0.11.0
  - @def9/ui@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [8ea7900]
  - @def9/core@0.10.0
  - @def9/admin-kit@0.10.0
  - @def9/ui@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [d749d6d]
- Updated dependencies [7953f46]
  - @def9/ui@0.9.0
  - @def9/core@0.9.0
  - @def9/admin-kit@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0
  - @def9/admin-kit@0.8.0
  - @def9/ui@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [341f2bf]
  - @def9/core@0.7.0
  - @def9/admin-kit@0.7.0
  - @def9/ui@0.7.0

## 0.6.0

### Minor Changes

- 8416f4e: Fastify serves module-provided public files. Billing ships customer return pages at `/billing/return` and related result paths. When appUrl points to the site root, hosted flows now default to the built-in return page. Explicit returnTo values still take precedence. Set returnPages to false to keep your previous root redirect and reserve the routes for your app.

  The pages inherit app branding from admin and verify Stripe checkout outcomes for the signed-in payer. Configure the Continue button with returnPages.continueTo (default /).

  Organization checkouts carry the tenant across tabs. Verified organization checkouts can continue to an app-provided local route with returnPages.organizationContinueTo and an :organizationId segment.

### Patch Changes

- 8416f4e: Set `stripe({ managedPayments: false })` to disable Managed Payments for your app's Checkout sessions when your Stripe account enables it by default. Leaving the option unset preserves the account default.
- Updated dependencies [8416f4e]
- Updated dependencies [2040664]
- Updated dependencies [d017441]
- Updated dependencies [9f444e2]
  - @def9/core@0.6.0
  - @def9/admin-kit@0.6.0
  - @def9/ui@0.6.0

## 0.5.0

### Minor Changes

- 34b7769: Give organization owners a role of their own. Owners used to hold `system_admin` inside their organization, so changing what admins may do changed it for every owner too. Now there's a built-in **Owner** role on the Roles screen, with every permission that counts inside an organization.

  Existing owners and unused owner invites move to it by migration, and keep the access they have. If you run `def9 migrate` as a separate step, start the new version right after it, because owners have no access until then. If your code uses the ID `rol_system_admin-built-in` for owners, use `rol_tenant_owner-built-in`, or `ownerRoleId` from `getOrganizationRules`.

  Organizations are now separate from the people who run the app. App-wide roles, `system_admin` included, count only outside organizations. The `organizations:organizations.enter` permission is gone. In its place, `organizations.read`, `organizations.update` and `organizations.remove` manage organizations from outside, under **All organizations** in the admin, without showing their members or data. `system_admin` gets them when the app starts, and roles of your own that had `enter` need them added. **To keep helping customers inside their organization, have them invite you.** Existing data that nobody has adopted yet can no longer be opened first.

  Organizations can have API keys of their own. Created with an organization open, or with the `Def9-Tenant` header, a key works in that organization only, with the roles it was given. Owners can create them. **Keys you already have belong to the app and stop working inside organizations**, so create new ones there for integrations that send the header.

  Organizations can also have roles of their own. Their owners create them on the Roles screen with the organization open, or with the `Def9-Tenant` header, and nobody outside can see, change or give them. A role there can only grant permissions its editor has in that organization. **Roles made outside organizations can no longer be held inside one.** A migration gives each organization its own copy of the roles its members and invites use, so they keep their access. From then on, changing the app's role leaves the copies as they are. If your code gives members a role by its ID, create that role in the organization first.

  With `signUp: false`, an invite now lets a new person create one account, with a password or with Google or GitHub. Before, a new owner without an account couldn't get in. On a page of your own, pass the token as `invite` to `signUp` or `finishProviderSignIn`. A tenant provider of your own supports this with `isInviteOpen`.

  A migration makes the roles tables again, so back up the database before you upgrade.

  `resource()` takes `tenant`, as contracts and operations do. A policy's functions get `tenant` and `canGrantRoles`. A tenant provider can name roles that any tenant may hold in `sharedRoles`.

  A first owner's invite that expired can be replaced with `createOwnerInvite`.

  If you wrote your own auth provider or `hasPermission`, count only `scope.roles` when it gets a `scope`.

  Give a permission that reaches beyond one organization `scope: "app"` in `definePermissions()`, and a role held inside an organization never grants it. The default, `scope: "tenant"`, works as before. Check your own permissions, because owners get every one without `scope: "app"`.

### Patch Changes

- Updated dependencies [34b7769]
  - @def9/core@0.5.0
  - @def9/admin-kit@0.5.0
  - @def9/ui@0.5.0

## 0.4.0

### Patch Changes

- 9a068a6: **A new app no longer lists a "Default organization".** The admin now shows data from before your app had organizations as **Existing data**, and only when there is some. Open it or adopt it from **All organizations**, without calling the API. Until someone adopts it, it can't be removed and nobody can be invited to it, because either could leave that data out of reach. Both answer `NOT_ADOPTED`, and `getExistingData` says whether data is waiting. `browseOrganizations` leaves it out until then.

  **The organization switcher says Platform where it said Whole app**, and the two are now apart: while an organization is open, the sidebar and search show only that organization's screens. Users, Roles, API keys, Billing and Usage data are on the platform. Old links to them inside an organization offer to open them there.

  If your own module has a `staffOnly` nav item, widget or search entry that doesn't run in a tenant, it's hidden inside an organization too. Set `inTenant: "optional"` to keep it there.

  Organizations adds a migration that renames the unadopted organization, which runs when the app starts. An app that owns its tables (`migrations: "app"`) can set the name of the organization with the ID `default` to `Existing data`, if it has no members.

  Handlers get `tenantHasData(tenant)`, which says whether any installed module keeps data in a tenant.

- Updated dependencies [9a068a6]
  - @def9/admin-kit@0.4.0
  - @def9/core@0.4.0
  - @def9/ui@0.4.0

## 0.3.0

### Patch Changes

- ffbc796: Every Def9 module now says what it's for in its `package.json`, such as `"def9": { "category": "payments" }`, so a directory can read it without running the module.
- ffbc796: Every Def9 module and adapter now has the npm keyword `def9`, so one search finds them all, and its `package.json` says which of the two it is, its ID and what it extends.
- ffbc796: The Prices step of the connection page now shows what it waits for, and updates by itself once the provider accepts the key.
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/admin-kit@0.3.0
  - @def9/ui@0.3.0
  - @def9/core@0.3.0

## 0.2.2

### Patch Changes

- 00898fd: Every Def9 module now has the npm keyword `def9-module`, so you can find them all with one search.
- @def9/admin-kit@0.2.2
  - @def9/core@0.2.2
  - @def9/ui@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [2321cfb]
  - @def9/ui@0.2.1
  - @def9/admin-kit@0.2.1
  - @def9/core@0.2.1

## 0.2.0

### Minor Changes

- 78c9bd7: What you fill with `bind()` is now called a **gap**: something a module asks your app for, such as the name billing puts on an organization's invoices. It used to be called an extension point, but [an extension](https://def9.dev/docs/extensions) is now a module that adds to others. The old names are gone, so your app may need changes.

  **If you use `bind()` with billing**, pass it `billing.contract.gaps.resolveCustomer` instead of `billing.contract.extensionPoints.resolveCustomer`. `bind()` and `bindings` stay the same.

  **If a module of your own uses `extension()`**, rename these:

  | Before                                                    | Now                                     |
  | --------------------------------------------------------- | --------------------------------------- |
  | `extension()`                                             | `gap()`                                 |
  | `extensionPoints` in `defineContract()`                   | `gaps`                                  |
  | `extensions` in `defineHandlers()`                        | `gaps`                                  |
  | `ExtensionFailedError`, which has the name in `extension` | `GapFailedError`, which has it in `gap` |
  | `ExtensionPoint`                                          | `Gap`                                   |
  | `ExtensionContext`                                        | `GapContext`                            |
  | `ExtensionImplementation`                                 | `GapImplementation`                     |
  | `ExtensionDefaults`                                       | `GapDefaults`                           |
  | `CallExtension`                                           | `CallGap`                               |

  **If you check for the error `EXTENSION_FAILED`**, check for `GAP_FAILED` instead. An operation fails with it when the function you bound, or the module's default, throws or returns the wrong shape. `details.gap` names it, such as `billing.resolveCustomer`. `EXTENSION_FAILED` now only means that an extension broke.

  **If you wrote your own transport**, handle the new `gap_failed` result of `invoke()`. A module's runner has `hasGaps` instead of `hasExtensionPoints`.

### Patch Changes

- 14f8e73: Keep your plans in a file of their own with `definePlans()`. It checks them where you write them, so your editor completes each field and points at a mistake, and you pass the result to `billing({ plans })`. Plans written directly in `billing()` work as before.
- 0a2022d: Fix a rare case where clicking to subscribe twice at once made two customers in
  Stripe, each with its own payment page.
- 41936c4: Search the admin from one dialog, opened with ⌘K or Ctrl+K. It finds pages, actions and records. Modules add their own with `search` in `defineAdmin()`, and nav items take `keywords`.

  Models and resources can declare `search`, the text fields `findMany({ search })` looks in, ignoring case and accents. Auth, organizations, billing and feedback now do, so their list operations take a `search` input. Billing's matches part of a name or email.

  Each of those modules adds a migration, and Def9 fills the new column for existing rows when the app starts. **If your app owns a module's tables** (`migrations: "app"`), add a nullable `searchText` text column to them in a migration of your own. A database adapter of your own must handle the `contains` and `missing` read options.

- 5b2cdd7: Admin pages now show a skeleton of their own layout while their data loads, and the logo only while their code does. To do the same in your screens, use `AdminPageSkeleton` from `@def9/admin-kit`, and `SkeletonText`, `SkeletonButton`, `SkeletonField` and `SkeletonGroup` from `@def9/ui/components/skeleton`.
- 2f7d35d: Billing is no longer tied to Stripe. Stripe is still the only provider, and
  `billing()` uses it as before, but its settings and some names have moved:

  - **Config:** pass Stripe's settings to `stripe()` from `@def9/billing/stripe`,
    as in `billing({ provider: stripe({ automaticTax: true }) })`. This replaces
    the `stripe` option, `checkout.automaticTax` and `checkout.taxIds`. The
    environment variables stay the same.
  - **Webhook:** change the address of your endpoint in Stripe to
    `/api/v1/billing/webhooks/payments`. Until you do, the app learns about
    changes once an hour.
  - **Admin:** the Stripe screen is now called Connection.
  - **API:** `receiveStripeEvent` is now `receiveEvent`, the error
    `STRIPE_UNAVAILABLE` is `PROVIDER_UNAVAILABLE`, `SNAPSHOT_REQUIRED` is
    `EVENT_NOT_READABLE`, and a customer's `stripeCustomerId` is
    `providerCustomerId`. The address that `changePlan` returns can be `null`.

  What is stored about customers, subscriptions and invoices moves to the new
  tables when the app starts.

- Updated dependencies [6cd0c13]
- Updated dependencies [71d79b2]
- Updated dependencies [6e61c22]
- Updated dependencies [78c9bd7]
- Updated dependencies [41936c4]
- Updated dependencies [5b2cdd7]
- Updated dependencies [1821b6d]
  - @def9/ui@0.2.0
  - @def9/core@0.2.0
  - @def9/admin-kit@0.2.0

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
