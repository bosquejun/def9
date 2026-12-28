# How Next.js loads and runs server code

Researched 28 December 2026 from the official docs, the source code and maintainers' pull requests, and by running small apps. Source links are pinned to the release I read. My own conclusions are marked **Inference**.

I used Next.js 16.5.3 with Turbopack and Cache Components, on Node.js 26 and macOS, with packages installed by npm, and Def9 0.4.0 from npm. **Ran** means I saw it happen in one of those apps. **Read** means I only have the docs or the source. I deployed nothing, so everything about Vercel is read.

## Answer

- **One process can hold five copies of a bundled file**: one each for pages, Route Handlers, Client Components rendered on the server, `instrumentation.ts` and `proxy.ts`. A package that stays outside the bundle is loaded once. `globalThis` reaches all of them.
- **Def9's packages only work outside the bundle.** Bundled, which is the default, my app didn't build. With them listed in `serverExternalPackages`, Def9 started from `register()` and answered.
- **An app's own modules are still copied.** They belong to the app, so Next.js always bundles them. `app.api(waitlist)` worked in `instrumentation.ts`. In a page and a Route Handler it failed with "The app has two copies of module waitlist".
- **A workspace package can't stay outside the bundle**, and nothing warns about it.
- **`next build` never calls `register()`.** It does load `def9.config.ts`, in several processes.
- **In `next dev`, a Def9 app kept on `globalThis` runs old code** until the server restarts.
- **Next.js doesn't wait for the app's own `SIGTERM` handler.**
- **`output: "standalone"` leaves out the app's `migrations` folder and the built admin.** Def9 then starts without the app's tables and says nothing.

## Copies

**Ran**, with the same result in `next start` and `next dev`. Each row has its own copy of every bundled file it imports.

| Copy                            | Who shares it                                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Pages                           | All pages, Server Actions, `generateMetadata`, `"use cache"` functions, and `after()` called from a page |
| Route Handlers                  | All Route Handlers and `sitemap.ts`                                                                      |
| Client Components on the server | Their first render                                                                                       |
| `instrumentation.ts`            | `register()` and what it imports                                                                         |
| `proxy.ts`                      | The proxy and what it imports                                                                            |

- An object on `globalThis` was the same in all five.
- An external package was one object in the four places that imported it, also when another package imported it. I didn't import one from a Client Component.
- For the proxy, don't count on this. The docs say it can be deployed apart from the app, and that you ["should not attempt relying on shared modules or globals"](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx?plain=1#L19).

Some server code runs in another process or thread, where `globalThis` is a different one. **Ran**:

| Command      | What runs                                              | Where                           | Is `register()` called?  |
| ------------ | ------------------------------------------------------ | ------------------------------- | ------------------------ |
| `next start` | Everything                                             | One process                     | Once, before any request |
| `next build` | Collecting page data and prerendering                  | Several child processes         | Never                    |
| `next dev`   | Requests                                               | One process                     | Once, before any request |
| `next dev`   | Checking pages, with Cache Components                  | A second thread of that process | Never                    |
| `next dev`   | `generateStaticParams`                                 | A new process each time         | Never                    |
| `next dev`   | A `"use cache"` function that is silent for 10 seconds | Another process                 | Never                    |

The second thread loaded every file of the route again, external packages included, and rendered its Client Components. My page's own code didn't run in it. [`experimental.devValidationWorker: false`](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/config-shared.ts#L1603) turns it off (read).

## Packages

- **What is bundled.** Everything a Server Component or Route Handler imports, [by default](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/serverExternalPackages.mdx). A [built-in list](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/lib/server-external-packages.jsonc) stays outside, including `pg` and `better-sqlite3`. ESM-only packages work both ways (ran).
- **`serverExternalPackages`** leaves a package to Node.js, with everything that package imports. Def9 then uses Node's copy of Zod while the app's contracts use a bundled one. That worked (ran). Zod keeps its descriptions [on `globalThis`](https://github.com/colinhacks/zod/blob/v4.6.7/packages/zod/src/v4/core/registries.ts#L104), so they shouldn't get lost between copies (read).
- **It's all or nothing for Def9.** With `@def9/core` bundled and `@def9/sqlite` and `@def9/auth` outside, the build stopped with "Expected an env declaration from defineEnv()" (ran). So a config and a package it imports can hold different copies of the same module.
- **Workspace packages are bundled even when listed** (ran, in `next build` and `next dev`). Turbopack only leaves out packages whose real path is [inside `node_modules`](https://github.com/vercel/next.js/blob/v16.5.3/crates/next-core/src/next_server/resolve.rs#L57-L61), and a workspace link points elsewhere. An [open pull request](https://github.com/vercel/next.js/pull/101833) by a member of the Vercel organization says this happens "without any message" and adds an experimental option for it.
- **`transpilePackages`** is for packages that ship TypeScript or JSX. Turbopack already compiles workspace packages without it. [A package can't be on both lists](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/transpilePackages.mdx?plain=1#L23-L29) (read).
- **External packages are reached through links** in `.next/node_modules`, with a hash in their name (ran). Open issues report that these break when [the output moves to another folder in Docker](https://github.com/vercel/next.js/issues/89851), when [packages are installed again elsewhere](https://github.com/vercel/next.js/issues/87737), and [on Vercel in some Bun workspaces](https://github.com/vercel/next.js/issues/95816) (read).

## Lazy loaders

- **`server: () => import("./server/handlers.ts")` works** in an app's own module and in an installed one, in `next start` and `next dev` (ran).
- **Imports ending in `.ts` work** in Turbopack without a setting. The type check in `next build` rejects them until `allowImportingTsExtensions` is on in `tsconfig.json` (ran).
- **Turbopack compiles what a loader points to, even if nobody calls it.** That is why the default build failed: it followed `@def9/auth`'s `admin` loader into its React screens and reported 158 errors, all from missing optional packages (ran).
- **The app's own `admin` loaders do the same.** A screen with `useState` stopped the build. With `"use client"` on top it built, but Next.js then also compiled the screen for its own pages (ran).
- **A comment keeps a loader out**: `import(/* turbopackIgnore: true */ "./admin/index.tsx")`. The build passed and no output file held the screen (ran, [docs](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/lazy-loading.mdx?plain=1#L304)). Node.js ignores the comment, so the CLI could still find the file (**Inference**).

## What Def9 uses from Node.js

I added that comment to the auth package in my app, so that everything could be bundled and compared. **Ran**, except where noted.

| Def9 uses                                                                                              | Packages outside the bundle | Packages bundled                                             |
| ------------------------------------------------------------------------------------------------------ | --------------------------- | ------------------------------------------------------------ |
| `node:sqlite`                                                                                          | Works                       | Works                                                        |
| The app's migrations, [imported by path](../../../packages/def9/src/app/migrations.ts)                 | Work, also as `.ts` files   | Fail: "Cannot find module as expression is too dynamic"      |
| `app.api()` with an installed module, from a page or Route Handler                                     | Works                       | Fails: "two copies of module auth"                           |
| `app.api()` with the app's own module, from there                                                      | Fails                       | Fails                                                        |
| [`AsyncLocalStorage`](../../../packages/def9/src/data/transaction.ts) for transactions (**Inference**) | One for the whole process   | One per copy                                                 |
| [Loader hooks](../../../packages/def9/src/server/admin/entries.ts), tried with small packages          | See the package's real file | See a compiled file in `.next/server/chunks`, not the source |

`process.cwd()` is the project folder in `next start` and `next dev`. The standalone server first changes to its own folder.

An app's own module fails because Def9 [compares the module object](../../../packages/def9/src/server/api.ts). I changed that line to compare IDs in my copy. The page and the Route Handler could then call the module, and its transactions worked (ran).

## Building

- **Which processes.** `next.config.ts` runs in the main one. App code runs in child processes that collect page data and prerender. In a build of 72 pages, four of them each started my stand-in for Def9 (ran).
- **Ending.** Each ended with exit code 0 when its work was done. An open timer didn't hold it (ran).
- **`register()`** is [skipped on purpose](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/router-utils/instrumentation-globals.external.ts#L142) (read and ran).
- **How code can tell.** `process.env.NEXT_PHASE` is `phase-production-build`, [set just before those processes start](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/build/index.ts#L2431) (read and ran). I found no mention of the variable in the docs, but [Payload reads it too](https://github.com/payloadcms/payload/blob/v3.97.0/packages/payload/src/index.ts#L925). It isn't set yet while `next.config.ts` loads, which gets a `phase` argument instead.
- **Required variables.** A missing one stopped the build with Def9's own message, because the config is loaded there. With `DEF9_CLI_BUILDING=1`, which `def9 build` already sets, it passed (ran).

## Editing

**Ran** in `next dev`:

- After an edit, the next request loads that file and the files that import it again, once per copy. Files that didn't change mostly stay. A changed `.env` loads everything again. An edited external package isn't loaded again.
- **Nothing stops what an old copy started.** After five edits, twelve timers were running where three belonged. Connections opened by a file would pile up the same way (**Inference**).
- **`globalThis` survives every edit.** Of the files I changed, only `next.config.ts` restarted the process.
- **`register()` isn't called again**, not even after `instrumentation.ts` itself changes.
- **So Def9 on `globalThis` goes stale.** With the ID comparison in place, I edited a service, a page, the Def9 config, `instrumentation.ts` and `.env`. The old service kept answering until a change to `next.config.ts` restarted the server. It made no difference whether `register()` or a page had started Def9.
- **Old code can come back in a Route Handler.** I edited one file, then another that `proxy.ts` also imports. The Route Handler returned to the old version of the first file, in all six tries. It didn't happen without `proxy.ts`, or with `next dev --no-server-fast-refresh`. Three short searches of Next.js's issues found no report of it.

How others keep one instance (read):

- [Next.js's MongoDB example](https://github.com/vercel/next.js/blob/v16.5.3/examples/with-mongodb/lib/mongodb.ts) and [Prisma](https://www.prisma.io/docs/orm/v7/more/troubleshooting/nextjs) put the client on `globalThis`, only in development. That's enough for a client, because edits don't change it.
- [Payload](https://github.com/payloadcms/payload/blob/v3.97.0/packages/payload/src/index.ts#L1150-L1290) keeps its whole app there, in production too. In development it also listens to Next.js's reload messages over a WebSocket, and rebuilds itself on the next call.

## Stopping

**Ran**, by sending `SIGTERM`:

| Situation                                           | What happened                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| `next start`, a request with 3 seconds to go        | It finished and the caller got the answer                         |
| `next start`, `after()` work with 3 seconds to go   | It finished                                                       |
| `next start`, the app's own handler, nothing open   | It started and was cut off at once                                |
| `next start`, the app's own handler, a request open | It ran until the last request ended, then was cut off             |
| `NEXT_MANUAL_SIG_HANDLE=true`                       | Next.js did nothing. My handler exited, and the open request died |
| `next dev`                                          | The open request died and the handler was cut off                 |

- Next.js waits for requests and `after()`, then [calls `process.exit()`](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/start-server.ts#L516-L606). I found no public way to make it wait for more.
- The docs describe `NEXT_MANUAL_SIG_HANDLE` [only for the Pages Router](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/self-hosting.mdx?plain=1#L285-L291), but it worked from `register()`. It has to be set in the start command, not in `.env`.

## Files that get left out

Next.js [follows imports and file reads](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx) to decide what a deployment needs. **Ran** with `output: "standalone"` and Def9's packages outside the bundle:

- **Copied:** the packages, with the files behind their lazy loaders, such as the auth module's handlers and migrations.
- **Left out:** the app's `migrations` folder, and a stand-in for the built admin in `dist/admin`.
- **Nobody notices.** Def9 reads [a missing folder as "no migrations"](../../../packages/def9/src/app/migrations.ts). The app started and answered, and its own table was never created.
- **The fix worked:** `outputFileTracingIncludes: { "/*": ["./migrations/**/*", "./dist/admin/**/*"] }` in `next.config.ts` added both, and the table was created. The option doesn't affect fully static pages (read).

Also left out, by design: `public` and `.next/static`. `.env` and `.env.production` are copied (read).

## Where Vercel differs

All read:

- **Processes.** Routes are grouped into [as few functions as possible](https://vercel.com/docs/functions/runtimes#functions-created-per-deployment), and routes with their own settings [are kept apart](https://vercel.com/docs/functions/configuring-functions/advanced-configuration#bundling-vercel-functions). One instance [handles several requests at once in one process](https://vercel.com/docs/fluid-compute#isolation-boundaries-and-global-state). So `globalThis` holds one Def9 app per instance, and there can be many instances (**Inference**).
- **Files.** The same tracing applies. [`process.cwd()` is the root of the project](https://vercel.com/docs/functions/runtimes#reading-files-in-a-function). Only `/tmp` can be written, and [a SQLite file can't keep an app's data](https://vercel.com/docs/functions/runtimes#file-system-support).
- **Stopping.** Code gets [500 milliseconds after `SIGTERM`](https://vercel.com/docs/functions/functions-api-reference#sigterm-signal).
- **Node.js.** [New projects get 26, and 24 is offered](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions). Def9 needs 24.

## What it means for Def9

These are options with their evidence. The developer decides. Everything here without a link is **Inference**.

1. **Where the packages load.** The evidence favors leaving every Def9 package outside the bundle, including modules and adapters by others. A `withDef9()` in `next.config.ts` could build that list. The other way, making everything safe to bundle, needs the comment on every `admin` loader, a fixed list of migrations instead of a folder, and an answer to each check that compares objects.
2. **How a page names the app's own module.** Something has to change here, whatever is decided about packages. Comparing IDs is the smallest change that I saw work. It gives up catching two versions of one package, which the check does today.
3. **Where Def9 starts.** `register()` runs once and before any request, but never in a build or in the extra development processes. Starting on first use covers those too, as long as a build is told apart. [`instrumentationInject`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/instrumentationInject.mdx), new in 16.5, is meant for wrappers like `withDef9()`, and adds a `register()` without the app writing the file (read).
4. **Edits in development.** One app on `globalThis` needs a way to notice them. Payload's way relies on messages that I didn't find in the Next.js docs. Keeping Def9's code out of `proxy.ts` avoids old code coming back in the API's Route Handler.
5. **Stopping on one server.** Unfinished jobs are cut off unless they can be picked up again later, or the app takes over with `NEXT_MANUAL_SIG_HANDLE` and then has to finish open requests itself.
6. **Files.** `withDef9()` could add the tracing setting. A missing `migrations` folder should probably say something in a deployed app.
7. **A sample in this repository** uses workspace packages, so it won't behave like an app that installs Def9 from npm.

## Not checked

- Anything on Vercel itself: how many functions an app gets, whether the app's own `SIGTERM` handler runs there, or the open issues above.
- pnpm, Yarn and Bun, Windows and Linux, and webpack.
- Calling Def9 from `proxy.ts`. I only tried a stand-in there.
- Building or serving the real admin in Next.js.
- What requests get when `register()` fails.
