# @def9/cli

## 0.11.0

### Patch Changes

- @def9/telemetry@0.11.0

## 0.10.0

### Patch Changes

- @def9/telemetry@0.10.0

## 0.9.0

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

### Patch Changes

- @def9/telemetry@0.6.0

## 0.5.0

### Patch Changes

- @def9/telemetry@0.5.0

## 0.4.0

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

- ffbc796: Cache slow results in your services. Define a cache with `defineCache()`, then call `cache.remember()` to reuse a value and `cache.delete()` to drop one that changed. Values are kept in memory unless you set `cache: { store }` in the config. The new `@def9/redis` package keeps them in Redis or Valkey, and `@def9/upstash` in Upstash.
- Updated dependencies [ce604ff]
  - @def9/telemetry@0.3.0

## 0.2.2

No changes in this release.

## 0.2.1

No changes in this release.

## 0.2.0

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

- e4e1d20: Hold a plan's member limit with `@def9/plan-limits`, the first extension you can install. It refuses new invites to an organization once its members and open invites fill its billing plan.

  Install it with `npx def9 add plan-limits`, and give every plan a `members` limit. You can use another name for the limit and write your own message. See [Plan limits](https://def9.dev/docs/plan-limits).

## 0.1.7

No changes in this release.

## 0.1.6

### Patch Changes

- d6863fc: Let people subscribe to plans and pay through Stripe with the new `@def9/billing` module. Name your plans, their limits and their Stripe prices in the config, and people pay on Stripe's own pages, so card numbers never reach your app. With `organizations()` installed each organization has a subscription, and without it each person does.

  The admin gets a page to choose, switch or cancel a plan and see invoices, and pages for you to follow customers, invoices, prices and Stripe's events. Read a customer's plan and limits in your own code with `getAccount`, and react to payments with events such as `subscriptionStarted` and `paymentFailed`.

  Add it with `npx def9 add billing`.

## 0.1.5

### Patch Changes

- 893c8da: Keep an app's data in Postgres with the new `@def9/postgres` package. Set `database: postgres()` in the config and the address in `DEF9_POSTGRES_URL`. Modules, models and generated migrations work as they do on SQLite, and `postgresJobs()` stores background jobs. An app still runs on one server at a time, and Def9 doesn't move data between databases.

  On Postgres, the function you pass to `transaction()` may run more than once, so change nothing but the database in it.

  Generated index names now have at most 63 characters, the most Postgres allows. Existing indexes keep their names.

- 28391af: On Windows, `def9` commands no longer print Node's `DEP0190` warning when they run npm, and `def9 develop` lets your app close properly before it restarts or stops.

  `def9 develop` now always ends normally after Ctrl+C. When npm passed the Ctrl+C on late, it could end as if something had killed it, although your app had closed properly.

- b414905: Use `def9 ui add` to copy React blocks and templates into your project. Review changes with `def9 ui diff` and apply updates to unedited files with `def9 ui update`, which also adds the blocks a newer template needs. The CLI bundles the registry for its own release.

  Generate editable resource screens from a local module’s admin configuration, eject individual routes and check for changed contract fields with `def9 ui check`.

  Configure admin branding, choose an installed module to render the signed-in layout and add sidebar widgets.

## 0.1.4

### Patch Changes

- 40717ee: `def9 create` ends with a link to the discussion where you can say what you're building. Def9 still doesn't report usage.
- 3883bb3: Coding agents can now find the docs for the version of Def9 you have installed. `@def9/core` includes them as Markdown, and `def9 create` and `def9 init` add a short block to `AGENTS.md` that says where they are, which commands to run and what is easy to get wrong. Your own text in the file stays as it is. If you have a `CLAUDE.md`, `def9 init` prints the line to add to it, because Claude Code otherwise skips `AGENTS.md`.

  `def9 upgrade` keeps the block up to date. To add it to an app you already have, upgrade and then run `npx def9 init`.

## 0.1.3

No changes in this release.

## 0.1.2

### Patch Changes

- 53337f5: `def9 check` and `def9 build` now fail when an operation has no handler, and name each one. Before, both passed and the app stopped at startup.

## 0.1.1

### Patch Changes

- d7486e9: The core package is now `@def9/core`, because npm doesn't allow the name `def9`. Import from `@def9/core`, `@def9/core/server` and `@def9/core/migrations`. The command is still `def9`. Version 0.1.0 can't be installed, so start from this one.

## 0.1.0

No changes in this release.
