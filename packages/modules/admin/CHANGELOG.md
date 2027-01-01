# @def9/admin

## 0.11.0

### Patch Changes

- Updated dependencies [e1fae3b]
  - @def9/client@0.11.0
  - @def9/admin-kit@0.11.0
  - @def9/core@0.11.0
  - @def9/telemetry@0.11.0
  - @def9/ui@0.11.0

## 0.10.0

### Minor Changes

- 8ea7900: For framework adapters that serve the admin themselves:

  - `buildAdmin()` can write the admin to a folder you choose, with `outDir` and `workDir`.
  - `developAdmin()` works without a port or an API address, for a framework that passes requests on to it. Hot reload then works through that framework too.
  - `findAdminPath()` returns where the app serves the admin, or `undefined` when it has none or turned it off.
  - `pageHeaders` in `@def9/http` has the admin's security headers.

### Patch Changes

- Updated dependencies [8ea7900]
  - @def9/core@0.10.0
  - @def9/admin-kit@0.10.0
  - @def9/client@0.10.0
  - @def9/telemetry@0.10.0
  - @def9/ui@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [d749d6d]
- Updated dependencies [7953f46]
  - @def9/ui@0.9.0
  - @def9/core@0.9.0
  - @def9/admin-kit@0.9.0
  - @def9/client@0.9.0
  - @def9/telemetry@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0
  - @def9/admin-kit@0.8.0
  - @def9/client@0.8.0
  - @def9/telemetry@0.8.0
  - @def9/ui@0.8.0

## 0.7.0

### Minor Changes

- 341f2bf: `admin({ enabled: false })` runs the app as a server without a frontend. `def9 build` skips the admin's browser files, nothing is served at `/admin`, and the log gives a setup token instead of a link. The module's API, permissions and stored settings stay, so you can turn it back on later.

### Patch Changes

- Updated dependencies [341f2bf]
  - @def9/core@0.7.0
  - @def9/admin-kit@0.7.0
  - @def9/client@0.7.0
  - @def9/telemetry@0.7.0
  - @def9/ui@0.7.0

## 0.6.0

### Minor Changes

- 8416f4e: Fastify serves module-provided public files. Billing ships customer return pages at `/billing/return` and related result paths. When appUrl points to the site root, hosted flows now default to the built-in return page. Explicit returnTo values still take precedence. Set returnPages to false to keep your previous root redirect and reserve the routes for your app.

  The pages inherit app branding from admin and verify Stripe checkout outcomes for the signed-in payer. Configure the Continue button with returnPages.continueTo (default /).

  Organization checkouts carry the tenant across tabs. Verified organization checkouts can continue to an app-provided local route with returnPages.organizationContinueTo and an :organizationId segment.

### Patch Changes

- Updated dependencies [8416f4e]
- Updated dependencies [2040664]
- Updated dependencies [d017441]
- Updated dependencies [9f444e2]
  - @def9/core@0.6.0
  - @def9/admin-kit@0.6.0
  - @def9/client@0.6.0
  - @def9/telemetry@0.6.0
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
  - @def9/client@0.5.0
  - @def9/telemetry@0.5.0
  - @def9/ui@0.5.0

## 0.4.0

### Minor Changes

- 9a068a6: **A new app no longer lists a "Default organization".** The admin now shows data from before your app had organizations as **Existing data**, and only when there is some. Open it or adopt it from **All organizations**, without calling the API. Until someone adopts it, it can't be removed and nobody can be invited to it, because either could leave that data out of reach. Both answer `NOT_ADOPTED`, and `getExistingData` says whether data is waiting. `browseOrganizations` leaves it out until then.

  **The organization switcher says Platform where it said Whole app**, and the two are now apart: while an organization is open, the sidebar and search show only that organization's screens. Users, Roles, API keys, Billing and Usage data are on the platform. Old links to them inside an organization offer to open them there.

  If your own module has a `staffOnly` nav item, widget or search entry that doesn't run in a tenant, it's hidden inside an organization too. Set `inTenant: "optional"` to keep it there.

  Organizations adds a migration that renames the unadopted organization, which runs when the app starts. An app that owns its tables (`migrations: "app"`) can set the name of the organization with the ID `default` to `Existing data`, if it has no members.

  Handlers get `tenantHasData(tenant)`, which says whether any installed module keeps data in a tenant.

### Patch Changes

- Updated dependencies [9a068a6]
  - @def9/admin-kit@0.4.0
  - @def9/core@0.4.0
  - @def9/client@0.4.0
  - @def9/telemetry@0.4.0
  - @def9/ui@0.4.0

## 0.3.0

### Minor Changes

- 9ffcce4: A new organization can have a logo and a web address of its own, not only a name. `createOrganization` takes a `slug` and a `logo`, and returns `SLUG_TAKEN` with a free one when someone has it. In the admin, people pick both when they create an organization, and change its name and logo later under **General**.

  **In the admin, an organization's pages now show its name and logo in place of your app's.** That covers the sign-in page at its address, the page an invite link opens, and everything inside it, including the browser tab. Your colors stay. Anyone who knows an organization's web address can see its name and logo without signing in, through the new public `getOrganizationBrand`. If that's too much for your app, refuse that operation with an extension. See [Show its name and logo](https://def9.dev/docs/organizations#show-its-name-and-logo).

  You can also create an organization for someone else, in the admin under **All organizations** or with `createOrganizationForOwner`. You get a link that makes one person its first owner. This takes the new permission `organizations:organizations.create`, which `system_admin` has. **With `allowCreate: false`, whoever holds it can now create organizations.** Before, nobody could.

  **`renameOrganization` is now `updateOrganization`**, and takes a `name`, a `logo` or both. Its route is still `PATCH /organizations/current`.

  Organizations adds two migrations, which run when the app starts. **If your app owns its tables** (`migrations: "app"`), write one of your own. Add a nullable `logo` text column to `organizations__organizations`, and set `searchText` to null there, because search now finds slugs too. Add a `firstOwner` integer column to `organizations__invites`, not null and 0 by default.

  - In an app with organizations, people can create an account on the admin's sign-in page. To turn that off, set `auth({ signUp: false })`. An organization's own address never offers it.
  - The organization switcher took the logo's place at the top of the admin's sidebar. Your logo shows there while no organization is open.
  - One person can create 20 organizations an hour. To change that, set `"organizations.createOrganization"` under `security.rateLimit.operations`.
  - An invite's link says which organization it's for, also before someone signs in. A page of your own can do the same with `previewInvite`.
  - `getOrganizationRules` and auth's `getSignUp` tell a page whether to offer creating an organization or an account.
  - A module that supplies tenants can set `tenants.brand` in `defineAdmin()` to find the name and logo a page shows, and `tenants.welcome` for what to say below the sign-in screen's heading. `useTenant().brand` has the result, and `TenantAvatar` in the admin kit draws it. A sign-in screen of your own gets `offerSignUp` and `children`.

- ce604ff: **Def9 now collects anonymous usage data**, from the CLI, running apps and the admin. It sends which commands ran and whether they worked, which of Def9's own modules an app has, and how often each one's admin screens were opened. It never sends names, emails, settings, error messages or anything your app stores. It sends nothing from CI or tests.

  **An app with the admin sends nothing until someone decides.** The admin asks after the first account is set up, and once in apps you upgrade, with a switch that starts on. Change it under Settings, then Usage data. This needs the new `admin:manageUsage` permission, and a new table, so run `def9 migrate` when you deploy. `@def9/admin` now needs a database. The CLI, and an app without the admin, say so once before they send anything. An app without the admin keeps its random ID in `.def9/telemetry.json`, which git ignores.

  To turn it off, run `npx def9 telemetry disable`, or set `DEF9_TELEMETRY_DISABLED=true` for one app or a server. `DEF9_TELEMETRY_DEBUG=1` prints the data instead of sending it. [Usage data](https://def9.dev/docs/telemetry) lists every field.

### Patch Changes

- ffbc796: People can sign in with Google and GitHub. Turn it on with `auth({ signInWith: [google(), github()] })` and set each one's client ID and secret. The admin's sign-in page then has a button for both. A page of your own can use `startProviderSignIn` and `session.finishProviderSignIn()`. See [Google and GitHub](https://def9.dev/docs/auth/google-and-github).

  In the admin's settings, **Password** is now **Sign-in methods**, where people also connect and disconnect accounts. **Its address changed** from `/settings/auth/password` to `/settings/auth/sign-in-methods`.

  A user may now have no password, and sets a first one with `setPassword`. Auth adds a migration, which runs when the app starts. **If your app owns auth's tables** (`migrations: "app"`), create `auth__identities` in a migration of your own.

  - `account.pages` in `defineAdmin()` adds pages that anyone can open to the admin, for a module that supplies its sign-in.
  - `ProviderMark` in `@def9/ui` draws Google's and GitHub's logos.
  - Short messages in the corner of the built admin, such as billing's after a payment, look right again. The admin's own security policy blocked their styles.

- ffbc796: Every Def9 module now says what it's for in its `package.json`, such as `"def9": { "category": "payments" }`, so a directory can read it without running the module.
- ffbc796: Every Def9 module and adapter now has the npm keyword `def9`, so one search finds them all, and its `package.json` says which of the two it is, its ID and what it extends.
- ffbc796: Creating the first admin takes one step less. With the admin installed, the app now logs a setup link that already holds the token, and `def9 develop` opens it in your browser. While an app has no system admin, `/admin` leads to the setup page instead of a sign-in form that can't work yet. **The log message changed**: with the admin installed, the token is at the end of the link, after `#token=`. An app without the admin still logs `Setup token: …`.

  - Set `DEF9_APP_URL`, or `url` in `defineConfig()`, to your app's public address to get the whole link on a server.
  - `GET /api/v1/auth/setup` (`getSetup`) says whether the app still needs its first system admin, for a setup page of your own.
  - The token stays the same while `def9 develop` runs, so saving a file no longer breaks a setup page you have open.

- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/admin-kit@0.3.0
  - @def9/ui@0.3.0
  - @def9/core@0.3.0
  - @def9/telemetry@0.3.0
  - @def9/client@0.3.0

## 0.2.2

### Patch Changes

- 00898fd: Every Def9 module now has the npm keyword `def9-module`, so you can find them all with one search.
- @def9/admin-kit@0.2.2
  - @def9/client@0.2.2
  - @def9/core@0.2.2
  - @def9/ui@0.2.2

## 0.2.1

### Patch Changes

- 2321cfb: The Def9 logo, wordmark and loader are now blue in light mode, where they were black, and stay white in dark mode. Favicons are blue.
- Updated dependencies [2321cfb]
  - @def9/ui@0.2.1
  - @def9/admin-kit@0.2.1
  - @def9/client@0.2.1
  - @def9/core@0.2.1

## 0.2.0

### Patch Changes

- 6cd0c13: On the admin sign-in page, the module pieces float in turn starting with auth, then organizations, admin and your module.
- 41936c4: Search the admin from one dialog, opened with ⌘K or Ctrl+K. It finds pages, actions and records. Modules add their own with `search` in `defineAdmin()`, and nav items take `keywords`.

  Models and resources can declare `search`, the text fields `findMany({ search })` looks in, ignoring case and accents. Auth, organizations, billing and feedback now do, so their list operations take a `search` input. Billing's matches part of a name or email.

  Each of those modules adds a migration, and Def9 fills the new column for existing rows when the app starts. **If your app owns a module's tables** (`migrations: "app"`), add a nullable `searchText` text column to them in a migration of your own. A database adapter of your own must handle the `contains` and `missing` read options.

- e6f48ca: The admin's sidebar no longer lists "All organizations". Staff open it from the organization switcher or from search.
  A page with no sidebar item now shows its title in the breadcrumbs.
- 5b2cdd7: Admin pages now show a skeleton of their own layout while their data loads, and the logo only while their code does. To do the same in your screens, use `AdminPageSkeleton` from `@def9/admin-kit`, and `SkeletonText`, `SkeletonButton`, `SkeletonField` and `SkeletonGroup` from `@def9/ui/components/skeleton`.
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
  - @def9/client@0.2.0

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
