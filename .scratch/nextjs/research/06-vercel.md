# What running on Vercel takes

Researched 28 December 2026 from the docs and source code of Vercel, Next.js and the Postgres providers, and from Def9's own code. Each limit names its plan and the date of its page. A *copy* is one running instance of the app. My own conclusions are marked **Inference**. I deployed and measured nothing.

## Answer

- **The Edge runtime isn't needed.** Vercel and Next.js both use Node.js by default, and Next.js has deprecated Edge. Def9 couldn't run on Edge as it is (**Inference**).
- **Background jobs can stay, but they run differently.** Vercel pauses a copy between requests, so Def9's worker can't be relied on. A job can run right after the response. A schedule can pick up the rest, such as retries: at most every 15 minutes on Hobby, every minute on Pro. Schedules are in beta.
- **That needs two changes in Def9's core** (**Inference**). Jobs with their own schedule never fire on a copy that has just started, and `app.jobs.run()` has no time limit.
- **Requests can reach Postgres through a connection pooler, migrations can't** (**Inference**). So an app needs two addresses, and Def9 has a setting for one.
- **Rate limits stop holding.** Each copy counts in its own memory. An app can plug in a shared store, but Def9 doesn't have one yet.
- **SQLite doesn't work.** The file is lost with the copy.

## Def9's features on Vercel

The verdicts are **Inference** from the findings below.

| Feature | On Vercel | What to know |
| --- | --- | --- |
| API, modules, services | As it is | They run on Node.js |
| Edge runtime | Doesn't work, isn't needed | `pg`, files and password hashing need Node.js |
| Jobs a request queues, and event listeners | Differently | `after()` can run them, and a schedule what's left. Needs `postgresJobs()` |
| Jobs with their own schedule | Doesn't work yet | Def9 counts from the moment a copy starts |
| Long jobs | Differently | 300 s on Hobby, 800 s on Pro, not Def9's 1 hour |
| The worker inside the app | Doesn't work | Its timer stops while a copy is paused. Set `worker: false` |
| Rate limits | Differently | Counted per copy until there's a shared store |
| Postgres, for requests | Differently | Pooled address, small pool, idle connections closed early |
| Migrations | Differently | Before the release, over a direct address |
| Refusing to start with migrations pending | As it is | Also stops a preview whose database is behind |
| Looking for changed tables at start | Doesn't work through Neon's pooler | The app starts, and every copy logs a warning |
| SQLite | Doesn't work | Files don't last |
| Cache in memory | Differently | One per copy |
| Cache on Upstash | As it is | One HTTPS request per command |
| Cache on Redis | Differently | Every copy opens its own connections |
| Next.js's page cache | As it is | Vercel hosts it |
| Passwords and sessions | As it is | People sign in again on each preview address |
| Google and GitHub sign-in | As it is in production | Previews need a fixed address |
| Setup token for the first admin | Differently | Each new copy replaces it, unless `DEF9_AUTH_SETUP_TOKEN` is set |
| Visitor's address | As it is | Once the adapter reads `x-forwarded-for` |
| Stripe webhooks | As it is in production | Protected previews turn them away |
| `close()` | Differently | Half a second at most, and not before a pause |
| Usage reports | Don't run | They need a server that Def9 starts, and a daily timer |

## Runtime

- **Node.js is the default** [on Vercel](https://vercel.com/docs/functions/functions-api-reference) and [in Next.js](https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config/runtime). Vercel [recommends it over Edge](https://vercel.com/docs/functions/runtimes/edge) "for improved performance and reliability".
- **Edge is being retired.** Next.js [deprecated it](https://nextjs.org/docs/messages/edge-runtime-deprecated) in 16.3. [Cache Components need Node.js](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents), and [Edge can't refresh cached pages](https://nextjs.org/docs/app/api-reference/edge) (ISR).
- **Def9 couldn't run there.** Edge offers [five Node.js modules and no file system](https://vercel.com/docs/functions/runtimes/edge#compatible-node.js-modules). Def9 hashes passwords with [Node.js's `scrypt`](../../../packages/modules/auth/src/server/passwords/hasher.ts), reads [migration files](../../../packages/def9/src/app/migrations.ts), and connects through [`pg`](../../../packages/databases/postgres/src/dialect.ts). **Inference:** supporting Edge would take a second database adapter and a second password hash.
- **`proxy.ts` runs on Node.js too**, and [that can't be changed](https://nextjs.org/docs/messages/middleware-to-proxy). On Vercel it runs [before the CDN cache](https://vercel.com/docs/routing-middleware), [in every region](https://vercel.com/docs/functions/configuring-functions/region) (fewer on Hobby).
- **Def9 can do little in it.** Next.js says not to rely on [shared modules or globals](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) there, nor to use it for [slow data fetching or as the full session check](https://nextjs.org/docs/app/getting-started/proxy). **Inference:** it can see whether there's a session cookie, redirect, and set headers. Real checks belong in the app, near the database.

## The life of a copy

- **Start.** Vercel starts a copy only [when no running one has room](https://vercel.com/docs/fundamentals/what-is-compute). One copy [serves several requests at once](https://vercel.com/docs/fluid-compute). Next.js calls [`register()` once per copy](https://nextjs.org/docs/app/guides/instrumentation), before its first request.
- **Pause.** After its last request, [Vercel pauses the copy](https://vercel.com/docs/functions/usage-and-pricing). It stays in memory, [but its timers don't fire](https://vercel.com/blog/the-real-serverless-compute-to-database-connection-problem-solved), and later it's deleted.
- **Stop.** A copy gets [`SIGTERM`, then 500 ms](https://vercel.com/docs/functions/functions-api-reference#sigterm-signal) (16 December 2026, no plan named). I found no signal before a pause. **Inference:** `close()` may never finish, so nothing can depend on it.
- **How long a request may take.** Hobby: [300 s](https://vercel.com/docs/functions/limitations#max-duration). Pro and Enterprise: 300 s by default, 800 s at most, 1,800 s in beta (11 December 2026). Work in `after()` [counts too](https://vercel.com/docs/functions/configuring-functions/duration).
- **What a slow start costs.** Vercel [keeps production warm on paid plans](https://vercel.com/docs/functions/debug-slow-functions) (15 December 2026). Production that nobody used for two weeks, or a preview for three days, takes [at least 1 s longer](https://vercel.com/docs/functions/runtimes#archiving) (18 November 2026). Def9 adds [its own work](../../../packages/def9/src/server/app.ts): it looks for pending migrations, replays every applied one to spot changed tables, and starts each module. **Inference:** that grows with the number of migrations.

## Work after the response

| | How often | How long | After a failure | State |
| --- | --- | --- | --- | --- |
| [`after()`](https://nextjs.org/docs/app/api-reference/functions/after) | After any response | What's left of the request's time | Lost | Stable |
| [Schedules](https://vercel.com/docs/schedules/limits) (16 December 2026) | Hobby: every 15 minutes. Pro: every minute | One function call | The next run | Beta |
| [Queues](https://vercel.com/docs/queues/concepts) (8 November 2026) | For each message | One function call | Tried again every 60 s by default, for up to 7 days | Beta |
| [Workflows](https://vercel.com/docs/workflows/pricing) (15 December 2026) | When started | One function call per step, no limit in all | A step is tried 3 more times | Stable for TypeScript |
| [Daemons](https://vercel.com/docs/daemons) (15 December 2026) | Always on | No limit | Restarted | Beta, no previews |

All five are on every plan.

- **Punctuality.** A scheduled run starts [up to 15 minutes late on Hobby](https://vercel.com/docs/schedules/limits), and up to 1 minute late on Pro by default. Runs can also [come later, overlap or arrive twice](https://vercel.com/docs/schedules/concepts).
- **Hobby's quotas.** Schedules: [5,000 runs a month](https://vercel.com/docs/schedules/limits) per team, and one every 15 minutes uses about 3,000 (**Inference**). Queues: [1,000,000 operations](https://vercel.com/docs/queues/pricing) (30 September 2026). Workflows: [50,000 events](https://vercel.com/docs/workflows/pricing) (15 December 2026). Daemons: [about 9 days of a 2 GiB one](https://vercel.com/docs/daemons/limits) (8 November 2026).
- **Who may wake the app.** A schedule can call [a private function with no address](https://vercel.com/docs/schedules/handle-runs), which needs no secret. A normal route is public and needs `CRON_SECRET`.
- **Previews.** Schedules are [off on preview branches](https://vercel.com/docs/schedules/concepts) until someone turns them on.
- **The older Cron Jobs** run only [once a day on Hobby](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) (5 November 2026).
- **Beta.** Vercel [doesn't recommend beta products](https://vercel.com/docs/release-phases) "in a full production environment".

### What this means for `app.jobs.run()`

All of this is **Inference** from Def9's code.

- **Any of the five could call it.** [`postgresJobs()`](../../../packages/databases/postgres/src/jobs.ts) hands each job to one caller, so overlapping calls are safe. The default store keeps jobs in memory and loses them.
- **`after()` is good enough for queued jobs.** The job is already in the database. If `after()` is cut off, a later scheduled run finds it.
- **Retries and delayed jobs wait for the schedule**, unless a request wakes the queue first: up to 30 minutes on Hobby and 2 on Pro, when Vercel is on time.
- **The worker has to be off.** Otherwise it can start a job just before a pause, and the job stands still.
- **Scheduled jobs never fire on a fresh copy.** [`start()` sets the last check to now](../../../packages/def9/src/jobs/queue.ts#L256-L262), and only later times count. So a schedule that wakes a new copy finds nothing due. That hits billing's hourly catch-up and the hourly cleanup of idempotency records. The store remembers each job's last run, but nothing reads it at the start.
- **It has no time limit.** [`run()`](../../../packages/def9/src/jobs/queue.ts#L319-L334) goes on until nothing is due, so Vercel may cut it off. A job cut off that way waits for its lease to end: 10.5 minutes with billing installed. Vercel's [`getDeadline()`](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package#getdeadline) says when time is up.
- **Billing's catch-up may take [10 minutes](../../../packages/modules/billing/src/server/events/catch-up.ts)**, more than Hobby allows. It saves its place only at the end, so a run that is cut off starts over.

## Postgres

- **Why a pooler.** Every copy opens its own pool, [10 connections](../../../packages/databases/postgres/src/provider.ts) by default, and [old versions keep theirs](https://vercel.com/blog/the-real-serverless-compute-to-database-connection-problem-solved) after a release. Neon's smallest database takes [112 direct connections, its pooler 10,000](https://neon.com/docs/connect/connection-pooling) (22 December 2026).
- **How many.** Neon advises [1 or 2 per copy, closed after 5 s idle](https://neon.com/docs/guides/serverless-connection-pooling) (15 December 2026). Supabase advises [1](https://supabase.com/docs/guides/database/connecting-to-postgres). Vercel [advises against 1](https://vercel.com/blog/the-real-serverless-compute-to-database-connection-problem-solved), because requests share a copy. Def9 [keeps one free for reads](../../../packages/databases/postgres/src/transactions.ts) while a transaction runs, so it wants at least 2 (**Inference**).
- **[`attachDatabasePool(pool)`](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package#attachdatabasepool)** closes idle connections before a pause. Its [source](https://github.com/vercel/vercel/blob/main/packages/functions/src/db-connections/index.ts) marks it experimental. It needs the `pg` pool, which [Def9's adapter creates](../../../packages/databases/postgres/src/dialect.ts#L92) and keeps to itself. So no app can use it today (**Inference**).
- **Def9's requests should work through a pooler (Inference).** Neon's pooler, and Supabase's on port 6543, lend a connection for one transaction. [Session settings and session locks don't work, `SET LOCAL` does](https://neon.com/docs/connect/connection-pooling). Def9 only uses `SET LOCAL`, and Kysely sends [statements without a name](https://github.com/kysely-org/kysely/blob/v0.29.9/src/dialect/postgres/postgres-driver.ts), as [Supabase asks](https://supabase.com/kb/troubleshooting/disabling-prepared-statements-qL8lEL).
- **Busy rows.** Def9 repeats a transaction that Postgres refuses, and [runs the last tries alone](../../../packages/databases/postgres/src/transactions.ts), but only within one copy. **Inference:** with many copies, writes to the same rows can fail more often.
- **Migrations don't work through one.** Kysely holds [a session lock](https://github.com/kysely-org/kysely/blob/v0.29.9/src/dialect/postgres/postgres-adapter.ts) around them, which [never works](https://www.pgbouncer.org/features.html) in such a pooler. [Neon](https://neon.com/docs/connect/connection-pooling) and [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) both say to migrate over a direct connection.
- **Looking for changed tables doesn't either.** Def9 [opens a second connection with a startup option](../../../packages/databases/postgres/src/dialect.ts#L72), which [Neon's pooler refuses](https://neon.com/docs/connect/connection-errors#unsupported-startup-parameter). Def9 catches the error and logs a warning.
- **Supabase's direct address is IPv6**, and [Vercel only reaches IPv4](https://supabase.com/docs/guides/platform/ipv4-address). Its session pooler on port 5432 has IPv4, and so does a paid add-on.

## Migrations

- **When.** Vercel's guides say to [migrate from CI before the release](https://vercel.com/kb/guide/migrate-a-python-api-from-heroku-to-vercel) (16 December 2026), never at app start or in a preview build that can reach production data. [Another guide](https://vercel.com/kb/guide/python-backend-on-vercel) migrates in the build, with a lock and a direct address.
- **Holding a release back.** [Deployment Checks](https://vercel.com/docs/deployment-checks) wait for CI. Or CI builds with [`vercel --prod --skip-domain`](https://vercel.com/docs/deployments/promoting-a-deployment), migrates, then promotes.
- **When the build reads the database** to make pages, migrations have to come before the build, because Def9 refuses to start there too (**Inference**).
- **The old version runs on the new tables for a while** either way, so a migration has to suit both (**Inference**).
- **Previews.** Next.js builds and serves with [`NODE_ENV=production`](https://nextjs.org/docs/app/guides/environment-variables), so a preview also refuses to start until its database is migrated (**Inference**). Neon can [make a database for each preview branch](https://neon.com/docs/guides/vercel-managed-integration) and suggests migrating it in the build (23 December 2026).
- **Rollback** [doesn't undo migrations](https://vercel.com/kb/guide/migrate-a-python-api-from-heroku-to-vercel). Hobby can go back [one deployment, Pro to any](https://vercel.com/docs/instant-rollback) (4 December 2026). **Inference:** the older version still starts, because Def9 checks for pending migrations, not for unknown ones.
- **Files.** Def9 imports migrations from a folder at run time. Vercel leaves out files it can't see being used, so an app must [list them](https://vercel.com/docs/functions/runtimes#file-system-support) (**Inference**).

## Shared state

- **In memory, each copy has its own.** **Inference:** 5 attempts at a password become 5 per copy, and start again with every new copy.
- **Upstash** is free up to [500,000 commands a month](https://upstash.com/pricing/redis) (no date, read 28 December 2026). A check takes [2 or 3](https://upstash.com/docs/redis/sdks/ratelimit-ts/costs), so that's about 170,000 to 250,000 checks (**Inference**). Def9 has a cache for Upstash, but no rate limit store.
- **Vercel's firewall** limits requests on all plans, [counted per region](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting). Hobby gets one rule and 1,000,000 allowed requests (20 November 2026). **Inference:** it protects an app, but can't replace a limit per account.
- **Vercel's Runtime Cache** is [per region and may drop entries](https://vercel.com/docs/runtime-cache) (15 December 2026). Hobby includes 1 million reads and 200,000 writes a month, in one cache for all the team's projects. **Inference:** fine for a cache, wrong for counters.
- **Postgres** is shared already. **Inference:** it could keep the counters, at the price of a write per check.

## Next.js's cache

- **Where things live.** Pages are on the CDN, with [a lasting copy in one region](https://vercel.com/docs/incremental-static-regeneration), per deployment, until 31 days without a visit (16 December 2026). Functions run in [one region on Hobby, up to three on Pro](https://vercel.com/docs/functions/configuring-functions/region) (16 December 2026).
- **Clearing a tag** reaches [every region within 300 ms](https://vercel.com/docs/incremental-static-regeneration). Hobby allows [50 calls a second per team, Pro 200](https://vercel.com/docs/caching/cdn-cache/purge) (15 December 2026). Above that the cache stays as it was, and `next/cache` only logs a warning.
- **`use cache` is in memory** and usually [doesn't last between requests](https://nextjs.org/docs/app/api-reference/directives/use-cache) there. [`use cache: remote`](https://nextjs.org/docs/app/api-reference/directives/use-cache-remote) does.
- **What's billed.** Reads and writes. Hobby includes [1 million reads and 200,000 writes a month](https://vercel.com/docs/pricing) (16 December 2026). A page with a static shell [still runs a function](https://vercel.com/docs/partial-prerendering) for the rest.

## Requests

- **The visitor's address.** Trust [`x-forwarded-for`](https://vercel.com/docs/headers/request-headers), which Vercel overwrites so that nobody can forge it (20 November 2026). `x-real-ip` holds the same. Behind another proxy, both hold that proxy's address. **Inference:** off Vercel, neither is safe unless a proxy you trust sets it.
- **Size.** [4.5 MB per request and response](https://vercel.com/docs/functions/limitations), and 20 MiB requests in beta on Pro (11 December 2026). A Server Action takes [1 MB](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverActions) unless changed (11 November 2026). Fastify, Def9's host today, takes [1 MiB](https://fastify.dev/docs/v5.0.x/Reference/Server/).
- **Changing addresses.** Each commit gets [a new address, each branch a lasting one](https://vercel.com/docs/deployments/generated-urls). `vercel.app` is on the [public suffix list](https://publicsuffix.org/list/public_suffix_list.dat), so browsers treat each address as a separate site. **Inference:** Def9's cookie works on all of them, but isn't shared. Its [origin check](../../../packages/http/src/rest/origin.ts) compares with the request's own host, so it needs no setting.
- **Google and GitHub.** Google wants [the exact address, with no wildcards](https://developers.google.com/identity/protocols/oauth2/web-server#uri-validation). GitHub [can allow every subdomain](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#redirect-urls), but warns against it unless you control them all, which nobody does on `vercel.app` (**Inference**). So a preview needs a fixed address: its branch's, or a [custom environment](https://vercel.com/docs/deployments/environments#custom-environments) with its own domain (Pro).
- **Protected previews.** [Standard Protection](https://vercel.com/docs/deployment-protection), on all plans, asks for a sign-in everywhere but on production domains (24 November 2026). **Inference:** it also turns away Stripe's webhooks.

## What I didn't check

- Nothing ran on Vercel. I don't know how long Def9 takes to start there, how many copies a real app gets, or how long a paused copy lives.
- Nothing ran through a real pooler. Supabase's may treat the startup option differently from Neon's.
- Prices beyond the free plans, and what Def9's own traffic would cost.
- How Queues or Workflows could replace Def9's job store instead of only waking it.
- How the admin's files are served there. Another ticket covers that.
- Bun and containers on Vercel, other hosts, and other Redis providers.
