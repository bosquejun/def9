# What a library can do with Next.js's cache

Researched 28 December 2026 from official docs, source code, security advisories and the project's issues. Next.js links are pinned to 16.5.3, the release I read and ran. Vercel's docs have no versions, so those are as they were that day.

**Run** means I tried it on that release: a throwaway app on Node.js 26 with Cache Components on, `next build` and `next start`, and a small ESM package compiled by `tsc`. **Read** means docs or source only. Everything about Vercel is read. My own conclusions are marked **Inference**.

## Answer

- **`"use cache"` works in a compiled npm package** (run), in a function or at the top of a file, as long as Next.js bundles that package. Under `serverExternalPackages` it's ignored without an error. A bundled adapter can still call a core that stays outside.
- **A package can cache its own functions, but not one that the app hands it** (run). A cached function gets plain values only, so `cached(fn)` can't be built on the directive. A package can offer helpers for the app's cached functions, or a cached function that takes an operation's name and input.
- **A package can tell that it's inside** (run). `cacheTag()` without tags does nothing in a cached function and throws everywhere else. Next.js also refuses `cookies()` and `headers()` there by itself, however many helpers are in between.
- **`AsyncLocalStorage` is empty inside** (run), without an error. A package that keeps the visitor there sees nobody.
- **Keys and tags are plain text** (run), including values that a function closes over.
- **Errors aren't stored. In production they lose their class, code and message at request time, but not while building** (run). Only `digest` always survives, even one that the package sets.
- **The database decides whether a page is static.** A page that reads SQLite without a directive is built once and never changes, with no warning. The same page on a database over a network fails the build (run).
- **On Vercel**, plain `"use cache"` at request time lives in one function instance's memory. `"use cache: remote"` uses the region's Runtime Cache, up to 2 MB per item (read).

**Inference:** this favours the directive in the app's code, and the rest in the package: the read, tags, lifetimes, errors and the refusal.

## Where the directive works

Run in `next build` and `next dev`, with Turbopack and with webpack:

| The package's code is                | `"use cache"`     | `cacheTag()` and `cacheLife()`               |
| ------------------------------------ | ----------------- | -------------------------------------------- |
| In `node_modules`, compiled by `tsc` | Works             | Work                                         |
| Linked from the same repository      | Works             | Work                                         |
| In `serverExternalPackages`          | Ignored, no error | Throw, even in the app's own cached function |

- **Why it works.** The compiler applies the directive [to packages as well](https://github.com/vercel/next.js/blob/v16.5.3/crates/next-core/src/next_server/transforms.rs#L100-L153), for pages and route handlers. It skips `proxy.ts` and `instrumentation.ts`. A cached function called from `instrumentation.ts` ran again each time, without an error (run).
- **Why an external package fails.** `cacheTag()` [checks a setting](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/cache-tag.ts#L6-L11) that only bundled code has. The error wrongly blames `cacheComponents`. `cookies()` and `io()` do work there (run).
- **A bundled package can call one that's outside.** A cached function in my adapter package called a stand-in core under `serverExternalPackages`. Tags, lifetimes and reuse all worked (run). Def9 needs this split, because [its other packages only work outside the bundle](https://github.com/bosquejun/def9/blob/d04641db631dd4719501e82a2131e0dbd0e89245/.scratch/nextjs/research/01-server-code.md).
- **Without Cache Components**, any file with the directive [fails the build](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/01-directives/use-cache.mdx) (run). **Inference:** such files need an entry point of their own.
- **Imports.** With TypeScript's `NodeNext`, `next/cache` doesn't resolve and `next/cache.js` does (run).

## Inside a cached function

- **Tags and lifetimes.** A package's helper can set both for the app's cached function (run). The docs [advise against hiding `cacheLife()` in helpers](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/cacheLife.mdx), because the lifetime is then hard to see.
- **Short lifetimes break callers.** If a package's cached function uses `cacheLife("seconds")`, an app's cached function around it needs a `cacheLife()` of its own, or [the build fails](https://github.com/vercel/next.js/blob/v16.5.3/errors/nested-use-cache-no-explicit-cachelife.mdx) (run).
- **A database** works over the package's own connection. I ran Kysely on SQLite, and added a wait to stand in for a network.
- **`AsyncLocalStorage` is empty** because Next.js [runs the function in a clean snapshot](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/use-cache-wrapper.ts#L777-L830), so that nothing from the request gets in.
- **React's `cache()` starts over inside.** A visitor that was already loaded outside is loaded again, and refused (run).

When a package's helper reads `cookies()` inside the app's cached function (run):

|                                  | The helper lets the error through                                             | The helper catches it and returns `null`                       |
| -------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------- |
| The function runs while building | Build fails                                                                   | Build fails                                                    |
| It only runs on a request        | **Build passes**                                                              | **Build passes**                                               |
| Request in production            | That part of the page fails. The status is 200, because the page had started | The signed-out version shows, and **nothing is logged**        |
| Request in development           | Error in the terminal                                                         | Error in the terminal, but the signed-out version shows        |

The swallowed answer wasn't stored (run). Next.js [remembers the first such error](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/request/cookies.ts#L63-L70) and [rejects the result](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/use-cache-wrapper.ts#L1284-L1296).

Ways to tell where the code runs. I ran the first and last in pages, route handlers, metadata, `generateStaticParams`, `after()`, Proxy and a timer:

|                                                                                                                                                    | `"use cache"` and remote | `"use cache: private"` | `unstable_cache`   | Elsewhere |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ---------------------- | ------------------ | --------- |
| [`cacheTag()` without tags](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/cache-tag.ts#L13-L42)                | Passes                   | Passes                 | Throws             | Throws    |
| `cookies()`                                                                                                                                        | Throws                   | Works                  | Throws             | Works in a request |
| `workUnitAsyncStorage`, from `next/dist`                                                                                                           | `"cache"`                | `"private-cache"`      | `"unstable-cache"` | Other names |

The first uses a public function, but nobody promises this use. The last isn't public at all.

## The key

This is one as a cache handler receives it (run, hashes shortened):

```text
["c0be8588",[{"email":"ana@example.com","org":"o1"}],["0b3e3f74","16.5.3"]]7b98aba9
```

It holds the function's ID, the arguments, a hash of the code, the Next.js version, and a hash of the environment variables that the code reads ([key](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/use-cache-wrapper.ts#L2452-L2497), [code hash](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/use-cache-wrapper.ts#L4085-L4170)). In development, with webpack, or with `process.env[name]`, the build's ID [replaces the code hash](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/01-directives/use-cache.mdx#cache-keys) (read).

All of these were run:

- **Closures are in it.** They arrive encrypted and are [decrypted for the key](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/use-cache-wrapper.ts#L2452-L2475). I could read `token-of-ana`.
- **Order matters.** `{ a, b }` and `{ b, a }` are two entries. So are a missing property and an `undefined` one.
- **Functions, class instances and symbols all become `"$T"`.** Two visitors passed as class instances shared one entry. Calling one or reading its property throws. Spreading an instance silently gives `{}`.
- **Module variables aren't in it.**
- **Imported code is in the hash.** A change to a file behind a lazy `import()` gave a new key. So did a new version of a package outside the bundle.
- **Code that's looked up isn't in it.** My package's cached function found the app's function by name. Changing the app's function didn't change the key. **Inference:** that's harmless in memory. In a store that outlives a deployment, new code gets the old code's answers.
- **The build's encryption key changes the cache key.** A clean build makes a new one, and then every cache key differs, even with the same code. Keeping `.next/cache` keeps it [for 14 days](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/app-render/encryption-utils-server.ts#L11-L14) (read). So does a fixed `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`. The docs on [reuse between deployments](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/01-directives/use-cache-remote.mdx#when-entries-are-not-reused) don't mention this.

The plain text is in the server's memory, and goes to any cache handler as it is. A prebuilt page also has a `.meta` file with its tags. If part of that page is rendered per request, the file holds the arguments and results of its cached calls too, compressed but not encrypted (run). The docs [warn against secrets and emails in both](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/authentication-with-cache-components.mdx).

## What survives

All run:

| Returned                                                                      | What the caller gets                        |
| ----------------------------------------------------------------------------- | ------------------------------------------- |
| Dates, `undefined`, `Map`, `Set`, bigints, `NaN`, typed arrays                | The same                                    |
| A property that's `undefined`                                                 | No property                                 |
| `Buffer`                                                                      | `Uint8Array`                                |
| Class instances, `URL`, functions, and objects without a prototype            | An error. `node:sqlite` returns such objects |
| An `Error` as a value                                                         | A plain `Error`, with a general message in production |
| 10,000 rows, 1.9 MB as JSON                                                   | The same. 26 ms to store, 8 ms per read     |
| 100,000 rows, 19 MB                                                           | The same. 270 ms to store, 88 ms per read   |
| More than the memory limit, 50 MB by default                                  | The same, but it isn't stored. [A console warning](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/lru-cache.ts#L136-L139) says so |

When a cached function throws, the caller gets this (run):

|                         | Class and `code` | Name and message | `digest` |
| ----------------------- | ---------------- | ---------------- | -------- |
| While building          | Kept             | Kept             | Added    |
| Request in production   | Lost             | Lost             | Kept     |
| Request in development  | Lost             | Kept             | Kept     |

- **A check on `error.code` can pass in the build and fail for a visitor.** The docs only describe [the two request rows](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/01-directives/use-cache.mdx#thrown-errors), and advise returning `{ ok: false, code }`.
- **A `digest` that the package sets gets through** (run), because Next.js [keeps one that's already there](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/app-render/create-error-handler.tsx#L83-L112). `notFound()` and `redirect()` cross the cache this way. The docs don't offer it to libraries.
- **Errors aren't stored** (run). Each request runs the function again. Calls that overlap share one run and its error.
- **An error while building fails the build**, also inside `<Suspense>`. If the page catches it, the fallback is stored as the page (run).
- **When data fails later**, a prebuilt page keeps its last good version. A part that's rendered per request fails, because the built-in store [drops an entry once it's due for a refresh](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/cache-handlers/default.ts#L1-L14) (run).

## The kinds of cache

|                               | One server (run)                                                    | Vercel (read)                                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whatever was built ahead      | Files in `.next`. Refreshes replace them, and they survive a restart | [ISR storage](https://vercel.com/docs/incremental-static-regeneration) in one region, and the CDN. Each deployment has its own. Dropped after 31 days without a visit                              |
| `"use cache"` on a request    | The process's memory. Gone after a restart                          | [One function instance's memory](https://vercel.com/docs/runtime-cache#using-use-cache:-remote). Gone when it stops                                                                               |
| `"use cache: remote"`         | The same memory, unless the app sets a handler                      | [Runtime Cache](https://vercel.com/docs/runtime-cache#limits-and-usage), one per region. 2 MB and 128 tags per item. Can be dropped early. Outlives a deployment if the cache key stays the same  |
| `"use cache: private"`        | One request                                                         | One request, then [the visitor's browser](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/01-directives/use-cache-private.mdx)                                         |
| React's `cache()`             | One page render. It does nothing in a route handler                 | The same                                                                                                                                                                                          |
| `unstable_cache`              | Files in `.next/cache`. They survive a restart                      | [Data Cache or Runtime Cache](https://vercel.com/docs/runtime-cache#how-a-new-deployment-affects-cached-data). Outlives deployments. 2 MB                                                          |
| The app's own `cacheHandlers` | Wherever the handler writes                                         | Not found in Vercel's docs                                                                                                                                                                        |

`cacheLife()` sets how long. The default refreshes after 15 minutes. `unstable_cache` takes any function, so a package could wrap the app's. But it stores JSON, so a date is a `Date` on the first call and a string later. It also keeps `AsyncLocalStorage`, which leaks (run, below).

## SSG, ISR and SSR

Run, unless marked:

| What the code does outside a cached function                                                | Result                                                             |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Nothing, or it only calls cached functions                                                  | Static. Refreshed on the shortest lifetime, which is ISR            |
| Reads `node:sqlite`, also inside `<Suspense>`                                               | **Static, never refreshed, no warning**                            |
| Waits for a database over a network                                                         | [Build fails](https://github.com/vercel/next.js/blob/v16.5.3/errors/blocking-prerender-dynamic.mdx) |
| The same, or `cookies()`, or `await io()`, inside `<Suspense>`                              | Static frame, and that part per request                            |
| The same database, with `export const instant = false` on the page                          | The whole page per request                                         |
| Calls a cached function that expires within 5 minutes, such as `cacheLife("seconds")`       | As uncached: needs `<Suspense>`                                    |
| Uses `Date.now()` or `randomUUID()`, also inside a package                                  | [Build fails](https://github.com/vercel/next.js/blob/v16.5.3/errors/blocking-prerender-current-time.mdx) |

- **`await io()`** before the read makes both databases behave the same, and allows the clock, also from a package (run). It [stops only while building](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/request/io.ts#L20-L118), and does nothing inside a cached function or outside Next.js. In an `after()` that a page started, [it throws](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/request/utils.ts#L29-L66) (read).
- **`generateStaticParams`** may read a database. Listed pages are built, and others are stored on their first visit. An empty list [fails the build](https://github.com/vercel/next.js/blob/v16.5.3/errors/empty-generate-static-params.mdx).
- **Metadata** that waits for a database fails the build if the rest of the page is static. It passes with `"use cache"`, or if another part is rendered per request.
- **Sitemaps and `GET` handlers** that wait for a database run on every request, without a warning. On SQLite they're frozen. With a cached function they refresh on its lifetime.

## What goes wrong

Mistakes that showed one visitor another's data (run):

- The visitor is in a module variable, and a cached function reads it.
- `unstable_cache` runs code that finds the visitor in `AsyncLocalStorage`. The first visitor's answer went to the second.

With `"use cache"`, the same `AsyncLocalStorage` code stored the signed-out answer for everybody. That's safe but wrong. The docs add one more: functions in a file with the directive at the top [can be called from the browser](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/01-directives/use-cache.mdx) once a Client Component imports them (read).

**Inference:** whatever decides what someone may see has to be an argument. A user's ID isn't enough if their role can change.

Open bugs (read):

- A read after `updateTag()` can [join another request's older run](https://github.com/vercel/next.js/issues/100345), and return the old data once.
- A cached function that never finishes [blocks its entry until a restart](https://github.com/vercel/next.js/issues/103574), on 16.5.3.
- Small entries hold [far more memory than the limit](https://github.com/vercel/next.js/issues/99848), about 22 times on Node.js 26 and 4 times on 24.
- Copying a new build over the old folder [leaves stale pages](https://github.com/vercel/next.js/issues/99680).

Fixed before 16.5 (read): [cross-user answers with binary arguments](https://github.com/vercel/next.js/security/advisories/GHSA-rhh4-g77r-r9qj), and [remote code execution through typed arrays](https://github.com/vercel/next.js/security/advisories/GHSA-673q-mjm6-r5xr). The December [advisories](https://github.com/vercel/next.js/security/advisories) aren't about this cache, but they put the safe minimum at 16.5.2.

## What it means for Def9

These are options with their evidence. A person decides. Everything here without a link is **Inference**.

- **Bundling.** `@def9/nextjs` has to be in the bundle, and the rest of Def9 outside. Next.js can load a bundled file several times, so the adapter can't keep state of its own.
- **Who writes the directive.** In the app, a reader sees what's cached, and the key covers every module that the file imports. In the package, by an operation's name, it's shorter. But the key then misses the operation's code, and `"use cache: remote"` could serve answers from old code. A page that names a module by its ID has the same problem.
- **Refusing a visitor's data.** Reading the cookie at the moment of the read gets Next.js's own refusal, as long as the package never catches it. A visitor kept in `AsyncLocalStorage` needs the `cacheTag()` check, which only the bundled adapter can make. Either way, a function that only runs on a request passes the build.
- **Errors.** Return the code as a value, or put it in `digest`. The first is documented.
- **Both databases alike.** Calling `io()` before every uncached operation avoids frozen pages on SQLite, and lets services read the clock.
- **Personal data.** Def9 hashes its own cache keys. Next.js can't be told to. That leaves IDs as input, never emails or tokens.

## What I didn't check

- Anything on Vercel itself, including whether its builds keep the encryption key, and whether an app's `cacheHandlers` replace its Runtime Cache.
- A real Postgres server, and a connection pool that's first opened inside a cached function.
- Def9 itself in a Next.js app. I used small stand-ins.
- Server Actions, Draft Mode, and several servers behind one address.
- The open bugs. I read the reports and didn't reproduce them.
