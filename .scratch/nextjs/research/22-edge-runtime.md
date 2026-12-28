# What the Edge runtime allows, and what Def9 needs there

Researched 28 December 2026 from official docs, source code, release notes and the projects' issues. Next.js links are pinned to 16.5.3, the release I read and ran. Docs without versions, such as Vercel's, are as they were that day.

**Run** means I tried it: throwaway apps on Next.js 16.5.3 and Node.js 26, with Def9 0.4.0 from npm, built by Turbopack and served by `next start`. Cache Components were off, because [Edge doesn't work with them](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/migrating-to-cache-components.mdx). **Read** means docs or source only. Nothing was deployed, so everything about Vercel is read. My own conclusions are marked **Inference**.

## Answer

- **An Edge page can call the app's API today** (run). `@def9/client` built and ran there with its types, while Def9 ran in a Node.js route of the same app. The page has to pass on the visitor's cookie, and has to know the app's address.
- **Def9 itself can't run there as it is. With changes, its core, auth and API did** (run). Six things stopped them, one after the other. With all six replaced in a copy, Def9 started in an Edge route in under 100 ms. Sign-in, sessions, transactions and calls to a module worked.
- **The database is the largest open part.** Def9's transactions need a session that stays open. On Edge that takes a driver over WebSockets, such as Neon's, and a connection there can't outlive its request (read). Def9 keeps one pool for as long as the app runs. I had no database to try it on.
- **Passwords can keep their hashes** (run). `@noble/hashes` checks a hash that Node.js's `scrypt` made, in about the same time. But it holds up everything else on that thread.
- **`instrumentation.ts` matters to every app** (run). Turbopack compiles it for Edge even in an app without Edge code. Importing Def9 at the top of that file stops the build, and a check of the runtime around the import fixes it.
- **An Edge page can cache data, but never the page itself** (run).
- **Edge may end with Next.js 16** (**Inference**). The next major version turns Cache Components on for every app, and Edge doesn't work with those. I found no version or date for removing Edge.

## Calling the app's API from an Edge page

```ts
const incoming = await headers()
const client = createClient({
  modules: { auth, waitlist },
  baseUrl,
  headers: { cookie: incoming.get("cookie") ?? "" },
})
```

- **What worked** (run): reads, a change, Def9's typed errors, and `getSession` for the signed-in visitor. An Edge page, an Edge Route Handler, a Node.js page and a Node.js route all gave the same answers. `next build` checked the types of inputs and results.
- **Time.** Four calls in a row took 7 ms on Edge and 5 ms on Node.js, on one computer (run). **Inference:** on Vercel each call is one more function request, and it travels from the visitor's region to the API's.
- **Cookies don't come back by themselves** (run). Signing in through the client in a Server Action returned the user, but the browser got no cookie. It did once the client's `fetch` option read each `Set-Cookie` header and passed it to `cookies().set()`. That worked on Edge and on Node.js.
- **The address on your own server** has to be a setting. When my page took it from the request, a forged `X-Forwarded-Host` header made the page call another address and send the visitor's session cookie there (run).
- **The address on Vercel.** The docs say to [use the incoming request's origin and pass on its cookies](https://vercel.com/docs/deployment-protection). That also gets through a preview's protection. `VERCEL_URL` doesn't help, because that address is protected too (read). A caller without a visitor, such as a schedule, needs the [bypass header](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation) (read).
- **IP addresses.** **Inference:** the API sees the page's server as the caller. Limits by IP address then count all visitors as one, unless the page passes the address on and the API has a reason to trust it.

## `instrumentation.ts` and `serverExternalPackages`

Next.js [compiles the file twice](https://github.com/vercel/next.js/blob/v16.5.3/crates/next-api/src/project.rs#L2439-L2446), once for each runtime. If the app has any Edge code, `register()` runs in both (run).

| `instrumentation.ts`                                                        | The app has                                                | Result          |
| --------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------- |
| Imports Def9 at the top                                                     | An Edge route, `middleware.ts`, or **no Edge code at all** | **Build fails** |
| `await import()` inside `if (process.env.NEXT_RUNTIME === "nodejs")`        | The same three                                             | Works           |
| Returns early when `NEXT_RUNTIME` isn't `nodejs`, then imports              | An Edge route                                              | Works           |
| Gives `() => import("./lib/app.ts")` to a package, which checks the runtime | An Edge route                                              | **Build fails** |
| Doesn't exist. `instrumentationInject` names a package's `register()`       | An Edge route                                              | Works           |

- **Why it fails.** Next.js bundles Def9 for Edge and follows the auth module's `admin` loader into packages that the app doesn't have.
- **Def9 could fix half of it** (run). I added a comment to the auth package that makes Turbopack skip that import. An app without Edge code then built and started, even with Def9 imported at the top. An app with an Edge route built too, but the route answered 500.
- **Where the check goes.** In the app's own file, as [the docs show](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/instrumentation.mdx). **Inference:** the build only drops an import when the check is right around it.
- **webpack**, with an Edge route: the check works, and the import at the top fails. Without Edge code it skips the Edge copy (run). [An open pull request](https://github.com/vercel/next.js/pull/95616) does that for Turbopack in development (read).
- **[`instrumentationInject`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/instrumentationInject.mdx)** is new in 16.5. With it, a config wrapper can start Def9 without a file in the app (run).
- **`serverExternalPackages` does nothing for Edge** (run). Only [the Node.js build reads it](https://github.com/vercel/next.js/blob/v16.5.3/crates/next-core/src/next_server/context.rs#L172-L200). On Edge everything is bundled.

## Def9 itself on Edge

What stopped it, in this order (run). The last column is **Inference**:

| What                                                                                    | When                 | What I used instead                    | What could stay                                                                        |
| --------------------------------------------------------------------------------------- | -------------------- | -------------------------------------- | -------------------------------------------------------------------------------------- |
| The auth module's `admin` loader, as above                                              | Compiling            | A comment that makes Turbopack skip it | The same comment in the published packages                                             |
| `node:crypto`, in nine files of the core and the modules                                | Collecting page data | `@noble/hashes`                        | The same. Web Crypto also hashes, but only asynchronously, and Def9's calls don't wait |
| `node:fs`, `path`, `url`, `os` and `module`                                             | Collecting page data | Small stand-ins                        | Handlers and migrations as static imports, which the CLI could write                   |
| `process.cwd()` at the top of [`createApp()`](../../../packages/def9/src/server/app.ts) | First request        | A fixed folder                         | Reading it only when files are needed                                                  |
| The database                                                                            | First request        | SQLite as WebAssembly, in memory       | Postgres over WebSockets                                                               |
| `@def9/http` answered every JSON body with `INVALID_JSON`                               | First POST           | A looser check                         | The same                                                                               |

- **The refused JSON.** `@def9/http` [only accepts objects made by its own `Object`](../../../packages/http/src/json-value.ts). In [Next.js's Edge sandbox](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/web/sandbox/context.ts), `request.json()` returns objects from another JavaScript context. `JSON.parse(await request.text())` doesn't have this problem (run). I don't know whether Vercel's own Edge does the same.
- **The app's own migrations are skipped without an error** (run). Def9 can't list the folder there and takes it for a missing one. Migrations that modules import did run.
- **Every Edge route and page has its own memory** (run). Two routes had two Def9 apps. **Inference:** rate limits, caches and jobs that live in memory don't add up there, and need a shared store.
- **A page could call the app's own module** (run). On Node.js that fails today, because the page and Def9 load separate copies, as the findings in `01-server-code.md` show. **Inference:** on Edge both are in one bundle.
- **What works unchanged** (run): `AsyncLocalStorage`, `Buffer`, nanoid, Kysely and Zod.
- **Vercel's own limits** (read): [five Node.js modules](https://vercel.com/docs/functions/runtimes/edge), which are `async_hooks`, `assert`, `buffer`, `events` and `util`, and no `eval`. A request body can have 4.5 MB. A [beta that raises this to 20 MiB](https://vercel.com/docs/functions/limitations) works on Node.js and leaves Edge out.
- **Keeping Node.js as it is.** For Edge, Next.js reads the [`edge-light` export condition](https://github.com/vercel/next.js/blob/v16.5.3/crates/next-core/src/util.rs#L360-L366), so a package can ship other files for it (read).

Size of the JavaScript that Next.js lists for one function, after gzip (run):

| What it contains                                                        | Route  | Page   |
| ----------------------------------------------------------------------- | ------ | ------ |
| Nothing                                                                 | 103 KB | 355 KB |
| `@def9/client`                                                          | 157 KB | 400 KB |
| Def9's core, auth, HTTP and one module of the app                       | 274 KB | 514 KB |
| Core, auth, organizations, HTTP, the Postgres adapter and Neon's driver | 305 KB |        |
| The same with billing and Stripe                                        | 361 KB |        |

Vercel allows [1 MB on Hobby, 2 MB on Pro and 4 MB on Enterprise](https://vercel.com/docs/functions/runtimes/edge) (read).

## Postgres from Edge

`pg` doesn't load there, because `node:util/types` is missing (run). Prisma's docs also say that it [isn't supported on Vercel's Edge](https://www.prisma.io/docs/orm/prisma-client/deployment/edge/deploy-to-vercel) (read). These drivers go over HTTP or WebSockets instead (read):

| Driver                                                                                | Transactions with code in between                                                                                             | Kysely                                                                           | Works with                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Neon's](https://github.com/neondatabase/serverless/blob/v1.2.2/README.md), over HTTP | No. Only [a fixed list of queries](https://github.com/neondatabase/serverless/blob/v1.2.2/CONFIG.md), at up to `Serializable` | [`kysely-neon`](https://github.com/kysely-org/kysely-neon/blob/v3.0.0/README.md) | Neon                                                                                                                                                                                                          |
| Neon's, over WebSockets                                                               | Yes                                                                                                                           | Kysely's own Postgres dialect, with Neon's `Pool`                                | Neon, [PlanetScale](https://planetscale.com/docs/postgres/connecting/neon-serverless-driver), or any Postgres [behind a proxy that you run](https://github.com/neondatabase/serverless/blob/v1.2.2/DEPLOY.md) |
| [Prisma's `ppg`](https://github.com/prisma/ppg-client/blob/v1.0.1/README.md)          | Yes, but its docs don't cover isolation levels                                                                                | None found                                                                       | Prisma Postgres                                                                                                                                                                                               |

- **`serializable` with retries.** [Def9's transactions](../../../packages/databases/postgres/src/transactions.ts) send ordinary SQL in one session, and try up to eight times. **Inference:** that works over WebSockets, and can't work over HTTP.
- **Def9's own adapter** loaded in an Edge route once Neon's driver took the place of `pg`, and it tried to connect (run).
- **One connection per request.** Neon's driver has to be [connected, used and closed within one request](https://github.com/neondatabase/serverless/blob/v1.2.2/README.md) (read). Def9 opens its pool at startup, so it needs another way there.
- **Supabase's** page on serverless drivers [uses `@vercel/postgres`](https://supabase.com/docs/guides/database/connecting-to-postgres/serverless-drivers), which npm marks as deprecated (read).
- **Distance.** Edge runs [near the visitor by default](https://vercel.com/docs/functions/configuring-functions/region) (read). **Inference:** each step of a transaction then travels to the database and back, and so does every retry.

## Passwords

I used the settings in [Def9's hasher](../../../packages/modules/auth/src/server/passwords/hasher.ts): N 32,768, r 8 and p 3. On this computer (run):

| Method                                                                                                   | One hash   |
| -------------------------------------------------------------------------------------------------------- | ---------- |
| Node.js's `scrypt`                                                                                       | 122–126 ms |
| [`@noble/hashes`](https://github.com/paulmillr/noble-hashes/blob/2.5.1/README.md) 2.5.1 in an Edge route | 109–115 ms |
| Its `scryptAsync`, which pauses for other work                                                           | 139–166 ms |

- **Existing accounts keep working.** It made the same hash as Node.js from the same password and salt (run).
- **Several at once wait for each other.** Three sign-ins together took 330 to 366 ms each on Edge (run). Node.js hashes outside the main thread.
- **Memory.** Each hash needs about 32 MB.
- **What doesn't work.** Web Crypto has no scrypt (run). `hash-wasm` was as fast here, but it compiles WebAssembly from bytes, which [Vercel blocks](https://vercel.com/docs/functions/runtimes/edge) (read). Next.js only warns about that in development, so a local test proves nothing.

## Server Actions, `after()` and streaming

- **A Server Action runs in the runtime of the page that uses it** (run). The same file ran on Edge for one page and on Node.js for another. `cookies().set()` and `revalidatePath()` worked on Edge.
- **`redirect()` fails in a form without JavaScript** (run). On Edge the browser gets an empty 500, and nothing is logged. Node.js answers 303. With JavaScript it works. I didn't find the cause. [A Next.js pull request](https://github.com/vercel/next.js/pull/99094) describes something similar for 15.5 (read).
- **Work can go on after the response** (run). An Edge route answered in 14 ms, and its `after()` finished 1.5 seconds later. It also ran after a page and an action. On Vercel it has to fit [the function's own time limit](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package) (read).
- **Streaming** worked (run).

## Caching without Cache Components

On an Edge page (run):

- **`fetch` with `next.tags` or `next.revalidate`** was cached. A Node.js page got the same entry, and it was still there after a restart.
- **`unstable_cache`** cached too.
- **`revalidateTag(tag, { expire: 0 })`** cleared entries for both runtimes, whichever one called it.
- **The page itself** is rendered for every request, and [a page's `revalidate` doesn't work on Edge](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/caching-without-cache-components.mdx).

## How long it will last

All read:

- **Deprecated since 16.3**, by [a maintainer's pull request](https://github.com/vercel/next.js/pull/93369) of April 2026, in favor of Node.js. Neither that nor [the docs](https://github.com/vercel/next.js/blob/v16.5.3/errors/edge-runtime-deprecated.mdx) say when it goes. Vercel [recommends moving to Node.js](https://vercel.com/docs/functions/runtimes/edge).
- **The next major version** [turns Cache Components on everywhere and removes the option](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/partialPrefetching.mdx). **Inference:** unless Next.js makes the two work together, Edge pages and routes stop building there.
- **Next.js 16** came out in October 2025, and [a major version gets fixes for two years](https://nextjs.org/support-policy). **Inference:** that's until about October 2027, or later if the next one is late.
- **It's still maintained.** Fixes for Edge [keep landing](https://github.com/vercel/next.js/pull/101109). Its part of `use cache` was [removed as unused](https://github.com/vercel/next.js/pull/98139).
- **`middleware.ts`** stays on Edge. [The upgrade guide](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/upgrading/version-16.mdx) tells people who need Edge to keep it, though the name is deprecated too.
- **Security.** Edge routes that set cookies [showed HttpOnly ones in a header](https://github.com/vercel/next.js/security/advisories/GHSA-f3mh-rxg3-f5g2) until 16.4.5.

## What others did

All read. I found nobody who supported Edge and then gave it up.

| Project                                                                                                        | What it does                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Auth.js](https://github.com/nextauthjs/next-auth/blob/a1a16a5a77/docs/pages/guides/edge-compatibility.mdx)    | Splits its config in two: one file without the database for Edge, and one with it for Node.js. The guide says Next.js 16 may make this unnecessary                                                                                                                                             |
| [Better Auth](https://github.com/better-auth/better-auth/blob/v1.7.32/docs/content/docs/integrations/next.mdx) | Needs Node.js for calls to its own API in Next.js, and only looks at the cookie on Edge. [Password hashing](https://github.com/better-auth/better-auth/blob/v1.7.32/packages/better-auth/src/crypto/password.ts) uses Node.js's `scrypt` or `@noble/hashes`, chosen by export condition        |
| [Payload](https://github.com/payloadcms/payload/blob/v3.97.0/docs/production/deployment.mdx)                   | I found no support for Next.js's Edge. It does run on Cloudflare Workers, where an app has to [lower the cost of its password hashes](https://github.com/payloadcms/payload/pull/19070). [A draft plugin](https://github.com/payloadcms/payload/discussions/19202) would collect such settings |
| [Prisma](https://www.prisma.io/docs/orm/prisma-client/deployment/edge/deploy-to-vercel)                        | Runs on Edge through drivers over HTTP or WebSockets. Recommends Node.js                                                                                                                                                                                                                       |
| Drizzle                                                                                                        | Has a driver for each way to connect. The one for Neon over HTTP [throws when a transaction starts](https://github.com/drizzle-team/drizzle-orm/blob/v1.0.0-rc.6/drizzle-orm/src/neon-http/session.ts)                                                                                         |

## What it means for Def9

These are options with their evidence. A person decides. Everything here is **Inference**.

- **Edge pages that call the API** need nothing new in the core. They need a setting for the app's address, cookies that travel both ways, and the visitor's IP address for limits.
- **Def9 on Edge** changes `@def9/http`, the core, auth, organizations and billing, and adds a second way to connect to Postgres. With `edge-light` files, apps on Node.js could keep today's code.
- **Every app** needs the `NEXT_RUNTIME` check in `instrumentation.ts`, or a config wrapper that uses `instrumentationInject`. Skipping the `admin` import in Def9's packages would make a forgotten check harmless for apps without Edge code.
- **Migrations and memory** fail quietly on Edge: a folder that isn't read, and counters that each route keeps for itself. Def9 could refuse both at startup.

## What I didn't check

- Anything on Vercel itself: speed, memory, its JSON objects and protected previews.
- A real Postgres from Edge, with `serializable` transactions, retries and connections that end with the request.
- Organizations, billing, jobs and the admin on Edge. I only built the first two.
- `next dev`, except for the failing `redirect()`.
