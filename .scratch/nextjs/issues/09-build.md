# What `next build` needs from Def9

Type: grilling
Status: resolved
Blocked by: 01, 02, 06, 08

## Question

A prebuilt page, such as pricing, runs its queries while the app is being built. What does that build need, and what must it never do?

- **Data:** does `next build` read the app's real database? On Vercel that's Postgres. On one server with SQLite, the file may be on another machine than the build. A page that reads SQLite without a cache is built once and [never changes](02-cache-in-a-library.md#answer), and nothing warns about it.
- **Without a database,** as in many CI and Docker builds: does the build fail, or do those pages get made on their first visit? A cached read that can't reach the database stops the build, and a page that catches the error keeps its fallback.
- **Migrations:** a new page may need a new table. Do migrations run before the build, while the old version still answers requests, or after it? A build runs with `NODE_ENV=production`, so Def9 [refuses to start](../../../packages/def9/src/app/config.ts) in it while a migration is pending.
- **Migration files:** Def9 [imports them from a folder](../../../packages/def9/src/app/migrations.ts) while it runs, and Vercel leaves out files it can't see being used. Listing them in `outputFileTracingIncludes` [worked](01-server-code.md#answer). Who lists them, and does Def9 say something when the folder is missing? Today it takes that for "no migrations".
- **Size:** following Def9's config from a function brings in about 48 MB, 37 MB of it [the admin's builder and screens](05-serving-the-admin.md#answer), which no function needs. Who leaves them out?
- **Preview deployments:** which database do they read, and can one change production's tables?
- **Environment variables:** `def9 build` lets [required ones be missing](../../../packages/def9/src/app/env.ts) while it builds. How does `next build` do the same without hiding one that the app needs later? `DEF9_CLI_BUILDING=1` gets a build past them.
- **What a build must not do:** run jobs, replace the setup token, report usage or change data. Several of its processes load the config, and each may start Def9. One process can also call the function in `next.config.ts` twice, so whatever a wrapper starts there has to start once. Even a query can change data: billing's list of plans [asks the payment provider for its prices and stores them](../../../packages/modules/billing/src/server/plans/service.ts) when the config has one that was never read.

## Answer

A database, when a prebuilt page reads from it, and nothing else that changes data. Decided with the developer on 28 December 2026.

- **Order:** `def9 migrate`, then `next build`. The old version still answers requests meanwhile, so a migration adds before a later one removes.
- **Without a database** the build works, as long as no prebuilt page reads data. When one does, the build stops and names the operation. An app that builds without a database loads that data on each visit instead.
- **A build never** runs jobs, makes a setup token or sends usage data, however many of its processes load the config. It may read for prebuilt pages.
- **Environment variables:** a missing one stops the build only when a prebuilt page needs Def9. The app still refuses to start without it. Def9 can tell a build by `NEXT_PHASE`.
- **`withDef9()`** adds the migration files, leaves out the admin's builder and its screens' source, and stops the build when the app's migrations folder is missing.
- **Preview deployments** are for [What an app on Vercel has to set up](20-vercel-setup.md).

Nothing was run for this decision.
