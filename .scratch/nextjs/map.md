# Run Def9 inside a Next.js app

Label: wayfinder:map

## Destination

A written spec, `docs/specs/nextjs.md`, that's ready to build from. It covers adding Def9 to a Next.js app, so that one app serves its own pages, the API and today's admin. App pages can use SSG, ISR, SSR and Next.js's own cache, and their data still passes every operation's checks. The app deploys to Vercel like any other Next.js app, without a server that stays on. It also runs on one long-running server.

## Notes

- Domain: a new `@def9/nextjs` next to `@def9/fastify`, `@def9/core` (startup, the operation pipeline and jobs), `@def9/http` (the REST adapter and browser protections), `@def9/client`, the admin (`@def9/admin` and `@def9/admin-kit`), `@def9/cli`, and Vercel.
- Skills: grilling and domain-modeling for decisions, prototype for prototype tickets, with impeccable when it's a screen, and research for research tickets.
- Follow [AGENTS.md](../../AGENTS.md), [DESIGN.md](../../DESIGN.md), [the philosophy](../../docs/def9/philosophy.md) and [GLOSSARY.md](../../GLOSSARY.md). Add a term to the glossary when its ticket settles it. The [lexicon](../../docs/def9/lexicon.md) gets its new entries with the spec.
- Settled while charting, on 28 December 2026:
  - Next.js runs Def9, without a custom server. Fastify apps stay as they are.
  - **Vercel decides.** An answer that needs a server that stays on isn't an answer. A feature may work differently there, such as background jobs, as long as Def9 says how. That includes long-running jobs, which Def9 doesn't promise there. One long-running server may do more.
  - Next.js 16.5 or newer, with the App Router, Cache Components and the Node.js runtime. At least 16.5.2, because [security advisories](https://github.com/vercel/next.js/security/advisories) cover the two releases before it.
  - The admin stays the same React app at `/admin`, and modules' screens don't change.
  - Modules and contracts know nothing about Next.js, so the same module runs on Fastify and on Next.js. Contracts may gain neutral facts that caching needs, such as which mutations change what a query returns.
  - App pages get data only through operations. A cached result never reaches someone who couldn't have loaded it themselves.
  - The core, the CLI and `@def9/client` stay free of React. Two rules loosen for the Next.js adapter only: [framework adapters contain no React](../../AGENTS.md), and [responses aren't cached by operation](../../docs/def9/caching.md).
  - `npx @def9/cli init` inside a Next.js project is the only way in. `def9 create` and the install guide stay on Fastify, and Next.js gets its own guide.
- Try every decision against three app pages and the admin, first on Vercel and then on one server:
  - **Pricing:** billing's plans. The same for everyone, and prebuilt.
  - **Changelog:** entries that an app's own module stores and someone edits in the admin. The same for everyone, and cached until an entry changes.
  - **Dashboard:** an organization's own data, for a signed-in member. Rendered for each request.
- Plan only. Throwaway prototypes are fine. When no tickets are left and **Not yet specified** is empty, write the spec from the decisions. Building it happens afterwards, in its own sessions.
- Next.js's docs for the installed version are in `apps/docs/node_modules/next/dist/docs/` after `bun install`.
- This repository is public, and so are this map and its research branches.
- Starting point on 28 December 2026:
  - Def9 runs its own process. [`createApp()`](../../packages/def9/src/server/app.ts) opens the database, handles migrations, starts jobs and then starts the host framework through [a contract](../../packages/def9/src/app/providers.ts) of `create`, `mount`, `start` and `close`. Next.js starts itself, so that contract doesn't fit it.
  - [In-process calls](../../packages/def9/src/server/api.ts) run as a given user or as the system, never as whoever sent the request. They find a module by comparing the object itself, so a second copy of a module counts as not installed.
  - [The REST adapter](../../packages/http/src/rest/adapter.ts) takes a plain request and returns a web `Response`, as a Next.js Route Handler does.
  - Vite builds the admin into static files. It finds the modules' screens with [Node's loader hooks](../../packages/def9/src/server/admin/entries.ts).
  - Jobs run in a worker inside the app, and [`app.jobs.run()`](../../docs/def9/jobs.md#running-jobs-yourself) runs the jobs that are due when something calls it. Jobs with their own schedule count as due only from the moment the app started.
  - Rate limits are [counted in memory](../../docs/def9/security.md#where-counts-are-kept). There's no store yet that several copies of an app could share.

## Decisions so far

- [How Next.js loads and runs server code](issues/01-server-code.md): Def9's packages have to stay outside Next.js's bundle. An app's own modules can't, and a page that calls one fails today, because Def9 compares the module object. Next.js also compiles the screens behind a module's `admin` loader, which can stop the build.
- [What a library can do with Next.js's cache](issues/02-cache-in-a-library.md): the evidence favors `"use cache"` in the app's own code, with the read, tags, lifetimes and refusals in `@def9/nextjs`. That part of the package has to be bundled, while Def9's other packages stay outside. The build misses some cached functions that read their visitor.
- [How cached pages find out about changes made elsewhere](issues/03-changes-from-elsewhere.md): only something that runs inside a request can clear a cached page. A background job can't, and gets no error, so it has to run in a request or send one. On one server a clear can also get lost, and then the old page stays until the next clear or the end of its lifetime.
- [How other backends live inside Next.js](issues/04-other-backends.md): most add one config, one catch-all route and a few helpers. Payload, the closest to Def9, starts on the first call and keeps one instance on `global`. All of them leave caching to the app's author, and code built on Next.js's internals broke most often.
- [How Next.js can serve a ready-built admin](issues/05-serving-the-admin.md): the evidence favors the built files in `public/admin`, with rewrites and headers that a wrapper adds in `next.config.ts`. The admin and its modules stay as they are. The app's `proxy.ts` still runs in front of it, and only the app can change that.
- [What running on Vercel takes](issues/06-vercel.md): nothing on Vercel needs the Edge runtime, and Def9 can't run there as it is. Background jobs can stay, run after a response or by a schedule, once a copy that has just started can run scheduled jobs. Rate limits need a store that copies share, and Postgres needs two addresses.
- [What the Edge runtime allows, and what Def9 needs there](issues/22-edge-runtime.md): an Edge page can call the app's API today, with the typed client and the visitor's session. Def9 itself ran there once six parts were replaced, but nobody has tried its Postgres transactions there. In every app, with or without Edge, importing Def9 at the top of `instrumentation.ts` stops the build.

- [What someone writes to put Def9 in a Next.js app](issues/07-setup.md): `framework: nextjs()` in the config, one `def9` object in a file of the app's own, a wrapper in `next.config.ts` and one API route. A page passes the module it wants, and Def9 compares modules by ID.
- [When Def9 starts, reloads and stops in a Next.js app](issues/08-lifecycle.md): on first use, once per copy, and a failed start is tried again. A job that was cut off runs again. In production, the app sets the token for its first admin.
- [How an app page reads data as its visitor](issues/11-reading.md): `def9.api(module)` runs as the visitor, and `.asPublic()` as nobody, so that a page can be prebuilt. A failed call throws, and the same query runs once per page.
- [What an app page may cache, and who decides](issues/12-caching.md): the page's author uses `"use cache"`, for everyone with public operations or for one visitor. Def9 checks the visitor outside the cache, and tags every result so that it can be cleared.
- [How soon a cached page shows a change](issues/13-freshness.md): the next visitor gets the new version. Def9 clears everything cached from a module when that module changes its data, also after a job. One call covers changes that Def9 can't see.
- [How an app page changes data](issues/14-changing-data.md): a normal Server Action calls the operation, and `def9.submit()` helps with forms. Def9 sets the session cookie, and these calls count towards rate limits.
- [How people sign in on app pages](issues/16-sign-in.md): the app writes its own pages with the auth module's operations. `def9.requireVisitor()` keeps a page for signed-in people, and one session covers pages, API and admin.
- [How an app page knows its organization](issues/17-organizations.md): the page passes it once to `def9.tenant()`, usually from its address. Someone who isn't a member sees "not found".
- [How Next.js serves the API](issues/10-api.md): one Route Handler under `/api`, where the app's own routes win. The API and the admin get every protection, and app pages the basic headers. On one's own server, the app names the proxy it trusts.
- [How data gets from the server to TanStack Query in the browser](issues/15-browser-data.md): the typed client works on both sides, through `def9.fetch` on the server, with TanStack Query's own React pieces.
- [How background jobs run without a server that stays on](issues/19-jobs.md): on Vercel, right after a response and on a schedule, within the time limit of a request. A job may be late, but isn't skipped. One long-running server keeps the worker.
- [What `next build` needs from Def9](issues/09-build.md): a migrated database when a prebuilt page reads data. A build runs no jobs, makes no setup token and sends no usage data.
- [How the admin is built and served in a Next.js app](issues/18-admin.md): `withDef9()` builds today's admin into `public/admin`. A prototype with the real admin worked, sign-in and hot reload included.
- [What an app on Vercel has to set up](issues/20-vercel-setup.md): Postgres with two addresses, a few variables and a schedule. The build stops when the config can't work there. Rate limits get a store in Postgres.
- [What the CLI does in a Next.js project](issues/21-cli.md): `init` adds the files and shows every change first. `next dev` and `next build` do everything, and Def9's own two commands pass on to them.

The developer started the build on 28 December 2026, before the trial on Vercel and the points below. [The spec](../../docs/specs/nextjs.md) has the order and what's built, and says when each of them comes.

## Not yet specified

- Public pages that a module brings along. Since 28 December 2026 a module can hand the host files to serve through `publicFiles`, as billing does for its pages after a payment. A Next.js app has to serve them too, probably the way it [serves the admin](issues/18-admin.md#answer).
- Trying the decided parts together in one small app on Vercel, before the first release. It also shows whether a page can miss a change there, as it [can on one server](issues/03-changes-from-elsewhere.md#answer).
- How it's proven afterwards: the sample app and what it shows, which existing test suites also run against a Next.js app, and which Next.js versions are tested. A sample in this repository uses workspace packages, which [Next.js always bundles](issues/01-server-code.md#answer), so it wouldn't behave like an app that installs Def9 from npm.
- What moving an existing Fastify app to Next.js takes, and whether the docs cover it.
- Logs, errors and [usage reports](../../docs/def9/telemetry.md) in a Next.js app. Usage reports start only with a host framework that Def9 starts itself.
- The order to build it in, what each release contains, and which docs pages change. [Deploy](../../apps/docs/content/docs/%28guide%29/deploy.mdx) and [the comparison with boilerplates](../../apps/docs/content/docs/%28guide%29/compare-saas-boilerplates.mdx) say today that Def9 does neither Next.js nor several servers, and [Postgres](../../apps/docs/content/docs/%28guide%29/postgres.mdx) says to avoid a pooler's address.

## Out of scope

- [The Edge runtime](issues/23-edge-support.md). Next.js on Vercel runs on Node.js, so normal hosting there doesn't need it, and Next.js has deprecated it. The developer ruled it out on 28 December 2026.
- The Pages Router, and apps without Cache Components.
- Ready-made app pages, such as sign-in, billing and team settings. They could get a map of their own.
- An admin made of Next.js pages.
- A separate Def9 server behind a Next.js frontend. [The typed client](../../docs/def9/client.md) already allows it.
- Static exports, which have no server.
- Other serverless hosts, several servers that people run themselves, and other React frameworks.
- Signing in through Auth.js. [The roadmap](../../docs/def9/roadmap.md) waits for a Next.js integration, but it's a change to the auth module.
