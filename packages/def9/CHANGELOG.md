# @def9/core

## 0.11.0

### Patch Changes

- @def9/telemetry@0.11.0

## 0.10.0

### Minor Changes

- 8ea7900: For framework adapters that serve the admin themselves:

  - `buildAdmin()` can write the admin to a folder you choose, with `outDir` and `workDir`.
  - `developAdmin()` works without a port or an API address, for a framework that passes requests on to it. Hot reload then works through that framework too.
  - `findAdminPath()` returns where the app serves the admin, or `undefined` when it has none or turned it off.
  - `pageHeaders` in `@def9/http` has the admin's security headers.

### Patch Changes

- @def9/telemetry@0.10.0

## 0.9.0

### Minor Changes

- 7953f46: Auth emits `userRemoved` once someone's account is removed, so your app can clean up what other modules keep for them. If you use billing without organizations, listen for it and call `cancelCustomer`, or Stripe keeps charging someone whose account is gone. See [Without organizations](https://def9.dev/docs/billing#without-organizations).

  A `resource()` can now take `afterRemove` next to its `model` and `policy` in `defineHandlers()`. It runs once a row is deleted, and never for a removal that was refused.

### Patch Changes

- @def9/telemetry@0.9.0

## 0.8.0

### Minor Changes

- 0cbbdf7: A module can bring its own frontend. Point its new `site` loader at a file that exports `viteSite()` from the new `@def9/vite` package, and the app serves that Vite app at `/` or any other path, next to the API and the admin. `def9 build` bundles it, and `def9 develop` serves it with hot reload.
- 0cbbdf7: `createApp(config).run()` starts an app as a server and stops it cleanly on `SIGTERM` or Ctrl+C, so a custom `src/server.ts` no longer needs its own signal handlers. `start()` and `close()` work as before, for tests and scripts.

### Patch Changes

- @def9/telemetry@0.8.0

## 0.7.0

### Minor Changes

- 341f2bf: `admin({ enabled: false })` runs the app as a server without a frontend. `def9 build` skips the admin's browser files, nothing is served at `/admin`, and the log gives a setup token instead of a link. The module's API, permissions and stored settings stay, so you can turn it back on later.

### Patch Changes

- @def9/telemetry@0.7.0

## 0.6.0

### Minor Changes

- 8416f4e: Fastify serves module-provided public files. Billing ships customer return pages at `/billing/return` and related result paths. When appUrl points to the site root, hosted flows now default to the built-in return page. Explicit returnTo values still take precedence. Set returnPages to false to keep your previous root redirect and reserve the routes for your app.

  The pages inherit app branding from admin and verify Stripe checkout outcomes for the signed-in payer. Configure the Continue button with returnPages.continueTo (default /).

  Organization checkouts carry the tenant across tabs. Verified organization checkouts can continue to an app-provided local route with returnPages.organizationContinueTo and an :organizationId segment.

- 2040664: `app.api(module).asPublic()` calls operations as nobody and offers only the ones with `auth: "public"`, so the result is safe to share or cache for everyone.

  `app.api()` and `ctx.api()` now find a module by its ID. Code that a bundler gave its own copy of a module reaches the installed one. Before, that failed with "The app has two copies of module". A config with two copies of a module is still refused.

  For framework adapters, `createFetchHost()` in `@def9/http` serves an app from web requests, with the same protections as the Fastify adapter. An adapter that restarts the app during development can set `developToken`, which keeps the first admin's setup token the same.

- d017441: Decide what everyone may do from the admin, with two new built-in roles. `authenticated` belongs to every signed-in person from the moment they sign up, and `public` to everyone, visitors included. Both start empty, so nothing opens until you add a permission to them.

  - A module opens a permission to visitors with `visitors: true` in `definePermissions()`. The `public` role accepts only those, and `authUser` can then be `null` in the handler.
  - `GET` and `PATCH /api/v1/users/me` let people read their own account and change their name, without a permission.
  - `authenticated` now appears in the `roles` of the session, `authUser.roles` and a user's roles. Check any code that expects an account without roles to have an empty list.
  - If your app has a role called `public` or `authenticated`, it keeps its name and what it grants, and the built-in one gets "(built in)" after its name.
  - API keys don't get `authenticated`. An app with its own `hasPermission` or auth provider isn't affected by either role.
  - The API reference marks operations that can be open to visitors.

- 9f444e2: Removing an account now ends its organization memberships. Before, the person stayed in the members list and still counted as an owner. An organization's only owner can't be removed until someone else is an owner too: `users.remove` answers `IN_USE` and names the organization. People whose accounts were removed earlier may still be listed, and an owner can remove them under **Members**.

  Invites made by a removed account stop working. Before, they still let people join, and create an account while sign-up was off.

  When you remove a member, the admin names the API keys they made there, since those keep working.

  Inviting someone or changing their role with an ID that no role could have is refused instead of failing with a server error.

  A tenant provider of your own can end memberships with `leaveTenants`, and an auth provider can say with `accountExists` whether an account is still there. Both are optional.

### Patch Changes

- @def9/telemetry@0.6.0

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

- @def9/telemetry@0.5.0

## 0.4.0

### Minor Changes

- 9a068a6: **A new app no longer lists a "Default organization".** The admin now shows data from before your app had organizations as **Existing data**, and only when there is some. Open it or adopt it from **All organizations**, without calling the API. Until someone adopts it, it can't be removed and nobody can be invited to it, because either could leave that data out of reach. Both answer `NOT_ADOPTED`, and `getExistingData` says whether data is waiting. `browseOrganizations` leaves it out until then.

  **The organization switcher says Platform where it said Whole app**, and the two are now apart: while an organization is open, the sidebar and search show only that organization's screens. Users, Roles, API keys, Billing and Usage data are on the platform. Old links to them inside an organization offer to open them there.

  If your own module has a `staffOnly` nav item, widget or search entry that doesn't run in a tenant, it's hidden inside an organization too. Set `inTenant: "optional"` to keep it there.

  Organizations adds a migration that renames the unadopted organization, which runs when the app starts. An app that owns its tables (`migrations: "app"`) can set the name of the organization with the ID `default` to `Existing data`, if it has no members.

  Handlers get `tenantHasData(tenant)`, which says whether any installed module keeps data in a tenant.

### Patch Changes

- @def9/telemetry@0.4.0

## 0.3.0

### Minor Changes

- ffbc796: Creating the first admin takes one step less. With the admin installed, the app now logs a setup link that already holds the token, and `def9 develop` opens it in your browser. While an app has no system admin, `/admin` leads to the setup page instead of a sign-in form that can't work yet. **The log message changed**: with the admin installed, the token is at the end of the link, after `#token=`. An app without the admin still logs `Setup token: …`.

  - Set `DEF9_APP_URL`, or `url` in `defineConfig()`, to your app's public address to get the whole link on a server.
  - `GET /api/v1/auth/setup` (`getSetup`) says whether the app still needs its first system admin, for a setup page of your own.
  - The token stays the same while `def9 develop` runs, so saving a file no longer breaks a setup page you have open.

- ce604ff: **Def9 now collects anonymous usage data**, from the CLI, running apps and the admin. It sends which commands ran and whether they worked, which of Def9's own modules an app has, and how often each one's admin screens were opened. It never sends names, emails, settings, error messages or anything your app stores. It sends nothing from CI or tests.

  **An app with the admin sends nothing until someone decides.** The admin asks after the first account is set up, and once in apps you upgrade, with a switch that starts on. Change it under Settings, then Usage data. This needs the new `admin:manageUsage` permission, and a new table, so run `def9 migrate` when you deploy. `@def9/admin` now needs a database. The CLI, and an app without the admin, say so once before they send anything. An app without the admin keeps its random ID in `.def9/telemetry.json`, which git ignores.

  To turn it off, run `npx def9 telemetry disable`, or set `DEF9_TELEMETRY_DISABLED=true` for one app or a server. `DEF9_TELEMETRY_DEBUG=1` prints the data instead of sending it. [Usage data](https://def9.dev/docs/telemetry) lists every field.

### Patch Changes

- ffbc796: Call your API from a frontend on another address. Name it in `security.allowedOrigins` and set `security: { cors: true }`, and browsers may call the app from it, with cookies. CORS stays off by default. An origin with a wildcard, which never matched anything, now stops the app at startup.

  If you mount Def9 on your own Fastify server, `protectFastify()` adds the security headers, the hostname check and CORS. Framework adapters get the same rules from `createHostProtection()` in `@def9/http`.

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

- ffbc796: Cache slow results in your services. Define a cache with `defineCache()`, then call `cache.remember()` to reuse a value and `cache.delete()` to drop one that changed. Values are kept in memory unless you set `cache: { store }` in the config. The new `@def9/redis` package keeps them in Redis or Valkey, and `@def9/upstash` in Upstash.
- Updated dependencies [ce604ff]
  - @def9/telemetry@0.3.0

## 0.2.2

No changes in this release.

## 0.2.1

No changes in this release.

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

- 71d79b2: Write extensions: modules that add to other modules. An extension can run your code before another module's operation and refuse it, such as to hold the member limit of a plan:

  ```ts
  const planLimits = defineModule({
    id: "plan-limits",
    contract: defineContract({ operations: {} }),
    adds: { memberLimit: before(organizations, "createInvite") },
    needs: [billing],
    server: () => import("./server/handlers.ts"),
  })
  ```

  The caller of a refused operation gets `403 EXTENSION_REFUSED` with your reason. An app installs an extension like any module, and turns one addition off with `{ ...planLimits(), adds: { memberLimit: false } }`. See [Extensions](https://def9.dev/docs/extensions).

  Any module can now list the modules it calls in `needs`, and the app doesn't start without them. `def9 describe` shows `needs` and `adds` for each module, and `def9 check` names additions without code. When code calls another copy of an installed module, the error says so instead of calling the module missing.

  **If you wrote your own transport**, handle the new `extension_refused` result of `invoke()`.

- 41936c4: Search the admin from one dialog, opened with ⌘K or Ctrl+K. It finds pages, actions and records. Modules add their own with `search` in `defineAdmin()`, and nav items take `keywords`.

  Models and resources can declare `search`, the text fields `findMany({ search })` looks in, ignoring case and accents. Auth, organizations, billing and feedback now do, so their list operations take a `search` input. Billing's matches part of a name or email.

  Each of those modules adds a migration, and Def9 fills the new column for existing rows when the app starts. **If your app owns a module's tables** (`migrations: "app"`), add a nullable `searchText` text column to them in a migration of your own. A database adapter of your own must handle the `contains` and `missing` read options.

- 1821b6d: Organizations have a `slug` made from their name, such as `acme-inc`. The admin's address now reads `/admin/o/acme-inc/`, and the `Def9-Tenant` header takes the slug or the ID, so older links keep working. A migration gives existing organizations a slug at startup.

  A tenant provider may now resolve what the caller named to a different tenant ID.

## 0.1.7

No changes in this release.

## 0.1.6

### Patch Changes

- f76f91d: Let people safely send a request again after a lost connection. Declare a mutation with `idempotent: true`, and Def9 runs it once for each `Idempotency-Key` and gives repeats the first answer. `@def9/client` adds a key and retries on its own, and takes your own `idempotencyKey` for a "Try again" button. Def9 keeps the answers in the app's database for a day, which `idempotency: { keepFor }` in the config changes.

  An app with such an operation gets one more migration, for the table that holds the answers. Leave the option off for operations that return a secret, because the answer is stored.

- ee6c5ca: A module's own defaults for its extension points, from `defineHandlers(module, handlers, { extensions })`, now work in an app that installs the module. Before, startup failed with "has no binding and no default" unless the app filled in every extension point itself.
- bd20c85: Leave server code out of your frontend's bundle. An app that uses the typed client now sends about 7 KB less, compressed.
- 2df0bf7: Handlers and services can tell an app without organizations from one with them: `tenant.implicit` is `true` in the one tenant that every call of a single-tenant app runs in. Use it in a module that treats a person and an organization differently, such as one that charges either.
- 69c2488: Receive requests from another service, such as a payment provider, with `webhook()` in a contract. The handler gets the exact text of the body and the headers you name, so it can check the sender's signature. The typed client leaves webhooks out.

## 0.1.5

### Patch Changes

- 893c8da: Keep an app's data in Postgres with the new `@def9/postgres` package. Set `database: postgres()` in the config and the address in `DEF9_POSTGRES_URL`. Modules, models and generated migrations work as they do on SQLite, and `postgresJobs()` stores background jobs. An app still runs on one server at a time, and Def9 doesn't move data between databases.

  On Postgres, the function you pass to `transaction()` may run more than once, so change nothing but the database in it.

  Generated index names now have at most 63 characters, the most Postgres allows. Existing indexes keep their names.

- 44ef482: A service that looks up an ID in the wrong format, such as `nope` for a model with `idPrefix: "bmk"`, now gets the same answer as for an ID that doesn't exist: `findById()` returns `null`, and `update()` and `delete()` return `false`. Before, all three threw a `ZodError`, and the app answered `500 INTERNAL` unless you checked the ID first. An invalid `where`, `select` or column value still throws.
- 6c4b150: `def9 check`, `def9 build` and startup now report a `resource()` whose model has `tenant: true` unless its contract sets `tenant: "required"`. Before, the check passed, but calls without a tenant answered `500`: every call when the contract left `tenant` out, and with `"optional"` those that named none in an app with organizations. If you see the new error, set `tenant: "required"` in the resource's `defineContract()`, or remove `tenant: true` from the model. Other operations in that contract can still set `tenant: "optional"` themselves.
- fe93558: A `resource()` can now store who owns a record without showing it. Before, `ownedBy` had to name a field of the entity, so every response included the owner's ID. It can now also name a column that only the model has:

  ```ts
  // contract.ts
  items: resource(Bookmark, { ownedBy: "ownerId" })

  // server/models.ts
  defineModel(bookmarks, { columns: { ownerId: z.string() } })
  ```

  `create` fills the column with the caller's ID, and nobody can send one. A policy from `defineResourcePolicy()` can use it in `scope` and in the `row` of its rules. If the model has no such column, TypeScript, `def9 check`, `def9 build` and startup report it. That now includes a misspelled `ownedBy`, which used to fail in `resource()`.

  An `ownedBy` that names an entity field works as before. To hide an owner you already store, move the field from the entity to the model's `columns`. The table stays the same.

- 834bf5e: A background job's `run` now receives its `id`, which stays the same on every try. Pass it to services such as payment providers as an idempotency key, so a retry doesn't repeat the work.

## 0.1.4

### Patch Changes

- 3883bb3: Coding agents can now find the docs for the version of Def9 you have installed. `@def9/core` includes them as Markdown, and `def9 create` and `def9 init` add a short block to `AGENTS.md` that says where they are, which commands to run and what is easy to get wrong. Your own text in the file stays as it is. If you have a `CLAUDE.md`, `def9 init` prints the line to add to it, because Claude Code otherwise skips `AGENTS.md`.

  `def9 upgrade` keeps the block up to date. To add it to an app you already have, upgrade and then run `npx def9 init`.

- afe4a83: `def9 check`, `def9 build` and startup now report a `resource()` whose `create` could never work, because its model has a column that nothing fills. Before, the check passed and every create answered `500`. If you see the new error, give the column a default, such as `.nullable().default(null)`, or leave `create` out of the resource's `operations`.

## 0.1.3

No changes in this release.

## 0.1.2

### Patch Changes

- 53337f5: `def9 check` and `def9 build` now fail when an operation has no handler, and name each one. Before, both passed and the app stopped at startup.
- 0e1209b: The package pages on npm link to the documentation at [def9.dev](https://def9.dev).
- 1f1e72b: The package pages on npm say more plainly what Def9 is, and the packages have keywords, so they're easier to find.

## 0.1.1

### Patch Changes

- d7486e9: The core package is now `@def9/core`, because npm doesn't allow the name `def9`. Import from `@def9/core`, `@def9/core/server` and `@def9/core/migrations`. The command is still `def9`. Version 0.1.0 can't be installed, so start from this one.

## 0.1.0

### Minor Changes

- 4407c34: First developer preview: typed modules on Fastify and SQLite, with auth, organizations, an optional React admin, a typed client and the `def9` CLI.
