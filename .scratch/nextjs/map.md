# Run Def9 inside a Next.js app

Label: wayfinder:map

## Destination

A written spec, `docs/specs/nextjs.md`, that's ready to build from. It covers adding Def9 to a Next.js app, so that one app serves its own pages, the API and today's admin. App pages can use SSG, ISR, SSR and Next.js's own cache, and their data still passes every operation's checks. The app deploys to Vercel like any other Next.js app, without a server that stays on. It also runs on one long-running server. An app that uses the Edge runtime is covered too, as far as Next.js still allows it.

## Notes

- Domain: a new `@def9/nextjs` next to `@def9/fastify`, `@def9/core` (startup, the operation pipeline and jobs), `@def9/http` (the REST adapter and browser protections), `@def9/client`, the admin (`@def9/admin` and `@def9/admin-kit`), `@def9/cli`, and Vercel.
- Skills: grilling and domain-modeling for decisions, prototype for prototype tickets, with impeccable when it's a screen, and research for research tickets.
- Follow [AGENTS.md](../../AGENTS.md), [DESIGN.md](../../DESIGN.md), [the philosophy](../../docs/def9/philosophy.md) and [GLOSSARY.md](../../GLOSSARY.md). Add a term to the glossary when its ticket settles it. The [lexicon](../../docs/def9/lexicon.md) gets its new entries with the spec.
- Settled while charting, on 28 December 2026:
  - Next.js runs Def9, without a custom server. Fastify apps stay as they are.
  - **Vercel decides.** An answer that needs a server that stays on isn't an answer. A feature may work differently there, such as background jobs, as long as Def9 says how. One long-running server may do more.
  - Next.js 16.5 or newer, with the App Router, Cache Components and the Node.js runtime. At least 16.5.2, because [security advisories](https://github.com/vercel/next.js/security/advisories) cover the two releases before it.
  - **The Edge runtime is supported too.** The developer decided this after charting, on the same day, knowing that Next.js has deprecated it. One app can't have both: with Cache Components on, a page or route that asks for Edge [stops the build](https://nextjs.org/docs/app/guides/migrating-to-cache-components#runtime--edge). Only the deprecated `middleware.ts` still runs there. So an app that uses Edge is a second kind of app, without Cache Components.
  - The admin stays the same React app at `/admin`, and modules' screens don't change.
  - Modules and contracts know nothing about Next.js, so the same module runs on Fastify and on Next.js. Contracts may gain neutral facts that caching needs, such as which mutations change what a query returns.
  - App pages get data only through operations. A cached result never reaches someone who couldn't have loaded it themselves.
  - The core, the CLI and `@def9/client` stay free of React. Two rules loosen for the Next.js adapter only: [framework adapters contain no React](../../AGENTS.md), and [responses aren't cached by operation](../../docs/def9/caching.md).
  - `npx @def9/cli init` inside a Next.js project is the only way in. `def9 create` and the install guide stay on Fastify, and Next.js gets its own guide.
- Try every decision against three app pages and the admin, first on Vercel, then on one server, and on Edge as far as [What Def9 does on the Edge runtime](issues/23-edge-support.md) decides:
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

## Not yet specified

- Trying the decided parts together in one small app on Vercel, before the spec is written. It also shows whether a page can miss a change there, as it [can on one server](issues/03-changes-from-elsewhere.md#answer).
- How it's proven afterwards: the sample app and what it shows, which existing test suites also run against a Next.js app, and which Next.js versions are tested. A sample in this repository uses workspace packages, which [Next.js always bundles](issues/01-server-code.md#answer), so it wouldn't behave like an app that installs Def9 from npm.
- What moving an existing Fastify app to Next.js takes, and whether the docs cover it.
- Logs, errors and [usage reports](../../docs/def9/telemetry.md) in a Next.js app. Usage reports start only with a host framework that Def9 starts itself.
- The order to build it in, what each release contains, and which docs pages change. [Deploy](../../apps/docs/content/docs/%28guide%29/deploy.mdx) and [the comparison with boilerplates](../../apps/docs/content/docs/%28guide%29/compare-saas-boilerplates.mdx) say today that Def9 does neither Next.js nor several servers, and [Postgres](../../apps/docs/content/docs/%28guide%29/postgres.mdx) says to avoid a pooler's address.

## Out of scope

- The Pages Router. Also the older ways to cache in an app without Cache Components, unless [What Def9 does on the Edge runtime](issues/23-edge-support.md) brings them in.
- Ready-made app pages, such as sign-in, billing and team settings. They could get a map of their own.
- An admin made of Next.js pages.
- A separate Def9 server behind a Next.js frontend. [The typed client](../../docs/def9/client.md) already allows it.
- Static exports, which have no server.
- Other serverless hosts, several servers that people run themselves, and other React frameworks.
- Signing in through Auth.js. [The roadmap](../../docs/def9/roadmap.md) waits for a Next.js integration, but it's a change to the auth module.
