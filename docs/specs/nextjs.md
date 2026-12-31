# Def9 inside a Next.js app

Started 28 December 2026. Step 1 and the admin of step 4 are built. Nothing is released: `@def9/nextjs` stays private until step 6.

A Next.js app serves its own pages, Def9's API and today's admin, and deploys to Vercel like any other Next.js app. Pages can use Next.js's own cache, and their data still passes every operation's checks. The reasons behind each decision are in [the plan](../../.scratch/nextjs/map.md) and its tickets. This page says what gets built, in which order.

## What an app writes

```ts
// src/def9.config.ts
import { nextjs } from "@def9/nextjs/config"

export default defineConfig({
  framework: nextjs(),
  database: postgres(),
  modules: [auth(), changelog()],
})

// src/def9.ts
import { createDef9 } from "@def9/nextjs"

export const def9 = createDef9(config)

// next.config.ts
import { withDef9 } from "@def9/nextjs/config"

export default withDef9({ cacheComponents: true, partialPrefetching: true })

// src/app/api/[...path]/route.ts
export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } = def9.handlers
```

`OPTIONS` isn't in [the setup decision](../../.scratch/nextjs/issues/07-setup.md#answer). Without it Next.js answers a browser's CORS check itself, and `security.cors` would do nothing.

A page reads data as its visitor, or as nobody when the result is for everyone:

```tsx
const { data: projects } = await def9.api(projectsModule).listProjects()

async function getPlans() {
  "use cache"
  return def9.api(billing).asPublic().listPlans()
}
```

## Build order

Each step ends with something that works and has tests in a real Next.js app.

| Step | What                                                                                                                                  | Decided in                                                                                                                                                                                                                                                                               | State |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| 1    | Setup, startup, the API, reading and changing data as the visitor                                                                     | [Setup](../../.scratch/nextjs/issues/07-setup.md#answer), [startup](../../.scratch/nextjs/issues/08-lifecycle.md#answer), [API](../../.scratch/nextjs/issues/10-api.md#answer), [reading](../../.scratch/nextjs/issues/11-reading.md#answer)                                             | Built |
| 2    | Cached pages that clear themselves: tags, `def9.visitor()`, `def9.clear()`, and the core noticing writes                              | [Caching](../../.scratch/nextjs/issues/12-caching.md#answer), [freshness](../../.scratch/nextjs/issues/13-freshness.md#answer)                                                                                                                                                           | Next  |
| 3    | `def9.submit()`, `def9.requireVisitor()`, `def9.tenant()`, `def9.fetch` for TanStack Query, and "not found" pages                     | [Changing data](../../.scratch/nextjs/issues/14-changing-data.md#answer), [sign-in](../../.scratch/nextjs/issues/16-sign-in.md#answer), [organizations](../../.scratch/nextjs/issues/17-organizations.md#answer), [browser data](../../.scratch/nextjs/issues/15-browser-data.md#answer) |       |
| 4    | The admin in `public/admin` (built), the API reference at `/api/docs`, and modules' `publicFiles`                                     | [Admin](../../.scratch/nextjs/issues/18-admin.md#answer), [API](../../.scratch/nextjs/issues/10-api.md#answer)                                                                                                                                                                           |       |
| 5    | Vercel: jobs without a worker, rate limits in Postgres, two database addresses, the files a deployment needs, and checks in the build | [Jobs](../../.scratch/nextjs/issues/19-jobs.md#answer), [building](../../.scratch/nextjs/issues/09-build.md#answer), [Vercel](../../.scratch/nextjs/issues/20-vercel-setup.md#answer)                                                                                                    |       |
| 6    | `def9 init` in a Next.js project, `def9 migrate` with a TypeScript config, the guide, and the first release                           | [CLI](../../.scratch/nextjs/issues/21-cli.md#answer)                                                                                                                                                                                                                                     |       |

A trial on Vercel with a real Postgres database comes with step 5, before anything is released. It needs a project and a database of its own.

## What step 1 does

- **Two kinds of host framework.** Def9 starts one that has `create`, such as Fastify. One with `startsDef9`, such as Next.js, starts Def9, so `createApp(config).start()` refuses it and names the commands to use. The core doesn't know Next.js.
- **Starting on the first request.** `createDef9()` starts the app once per process, whichever page or route needs it first. A failed start is tried again by the next request, and until then the API answers `503 UNAVAILABLE`. This start skips the comparison of tables with migrations, and usage reports.
- **After an edit in `next dev`,** the next request starts the new code, and the old app closes once its calls are done. The setup token stays the same, also after a restart, because it's kept in `node_modules/.cache/def9`.
- **The API** is `createFetchHost()` in `@def9/http`, which turns a web `Request` into a `Response`. It has the same protections, errors and limits on a body as Fastify, and passes the same shared tests.
- **`def9.api(module)`** runs as the visitor. The visitor is resolved once per page, and the same query runs once per page. `asPublic()` is new in the core too, for `app.api()`.
- **Changes** count towards rate limits, set the session cookie, and are refused when another site's page started them. During a render they stop before they run.
- **Modules are found by ID,** because Next.js loads an app's own module several times. An operation that only the page's copy has fails and says that the versions differ. `defineConfig()` still refuses two copies in one config.
- **`withDef9()`** keeps Def9's packages, and packages with a `def9` field in their `package.json`, out of the bundle. It also keeps admin screens out of the server build.
- **In a monorepo,** Next.js bundles linked packages whatever `withDef9()` says, once for pages and once for Route Handlers. Their screens are left out too, and an error from one copy reaches a page as the page's own `Def9Error`.
- **[The sample](../../apps/sample-nextjs/README.md)** shows a prebuilt page, pages for the visitor, forms and sign-in.
- **The visitor's address** counts on Vercel, or behind a proxy named in `trustProxy` or `DEF9_TRUST_PROXY`. Elsewhere all visitors share one limit, and a production server logs a warning.

## What the admin does

It was built before step 2, because an app without it feels unfinished.

- **`next build`** bundles today's admin into `public/admin`, or wherever `admin({ path })` says, and Next.js serves it as static files. `withDef9()` adds the rewrites and the [strict security policy](../def9/security.md#response-headers). The folder gets a `.gitignore` of its own.
- **`next dev`** starts Vite's server and passes the admin's address on to it, so an edit to a module's screen shows up in the open page. Vite's files are in `.next/cache/def9-admin`.
- **`admin({ enabled: false })`** builds and serves no admin, and removes the files that an earlier build left in `public`. A build also removes them after the admin moved to another path.
- **A taken address stops the build.** That's a page, a Route Handler or a `public` folder of the app at the admin's path.
- **The app's own `proxy.ts`** also runs for the admin. `next dev` warns about one that doesn't mention the admin's path, and shows the `matcher` that leaves it out.
- **The first admin:** `next dev` logs a link that opens the setup page with the token filled in.
- **`withDef9()` returns a function,** because only then does Next.js say whether it's building or developing. Keep it outermost when you use other wrappers.
- **A deployment** gets neither Vite nor the admin's source.

What it doesn't do yet:

- After you add or remove a module in `def9.config.ts`, restart `next dev`, or its screens don't change.
- An app with `basePath` can't have the admin. The build says so.
- Modules' `publicFiles`, such as billing's return pages, aren't served. The API reference isn't either.
- Every function carries all 6,000 icon files, since modules with screens depend on them. The admin itself doesn't change that. Step 5 looks at what a deployment needs.

## Known gaps in step 1

- Nothing clears a cached page yet. It stays until Next.js renews it.
- A build still makes a setup token. When it uses the same database as a running app, the running app's token stops working.
- Jobs run in the worker, also on Vercel, where a copy can pause at any time.
- `output: "standalone"` leaves out the app's own `migrations` folder.
- `def9 migrate` reads compiled files only, so the sample has a script that calls `applyPendingMigrations()`.
- Only Turbopack is supported. `next build --webpack` would compile the admin screens that it bundles.

## Still to decide

- What moving from Fastify to Next.js takes, and whether the guide covers it.
- What logs and usage reports look like without a server that stays on.
- Which Next.js versions the tests cover. Today it's 16.5.3.
