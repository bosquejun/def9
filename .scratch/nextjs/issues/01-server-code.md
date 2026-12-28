# How Next.js loads and runs server code

Type: research
Status: resolved

## Question

How does Next.js 16.5 bundle, load and run an app's server code, and what does that mean for a library that keeps one running app in the process? Cover `next dev`, `next build` and `next start` with Turbopack, and say where Vercel differs.

- **Copies:** how often does one process load a module that an app page, a Route Handler, a Server Action, `instrumentation.ts` and `proxy.ts` all import? Does an object kept on `globalThis` reach all of them? Def9 [finds a module by comparing the object itself](../../../packages/def9/src/server/api.ts), and the core keeps [transactions](../../../packages/def9/src/data/transaction.ts) in `AsyncLocalStorage`, so a second copy of either breaks it.
- **Packages:** which ones are bundled and which stay outside, for ESM-only packages and workspace packages? What do `serverExternalPackages` and `transpilePackages` change? Can an app's `def9.config.ts` and a package it imports end up with different copies of the same module?
- **Lazy loaders:** does `server: () => import("./server/handlers.ts")` work in an app's own module and in an installed one? Do imports that end in `.ts` work?
- **What Def9 uses from Node.js:** `node:sqlite`, [finding migrations in a folder](../../../packages/def9/src/app/migrations.ts) and importing them by path, `process.cwd()`, and [loader hooks](../../../packages/def9/src/server/admin/entries.ts).
- **Building:** which processes run server code during `next build`? Does `instrumentation.ts` run, and how can code tell that it's building?
- **Editing:** what does `next dev` load again after a change, and what happens to open connections and timers? How do other libraries keep one instance?
- **Stopping:** who hears `SIGTERM`, and what can still finish?
- **Files that get left out:** which ones do Vercel and `output: "standalone"` miss, such as migrations and the built admin, and how are they added?

Where the docs leave something open, try it in a throwaway app. Say for each answer whether it was run or only read.

## Answer

Def9 runs inside Next.js as long as its packages stay outside Next.js's bundle. An app's own modules always go into the bundle, and Def9 refuses them there today. So the core has to change before a page can call one.

- **Copies:** one process can load a bundled file five times: for pages, Route Handlers, Client Components rendered on the server, `instrumentation.ts` and `proxy.ts`. A package outside the bundle loads once. An object on `globalThis` reaches all five.
- **Def9's packages** stay outside through `serverExternalPackages`. When they're bundled, the build fails, because Next.js follows the auth module's `admin` loader into its React screens. Workspace packages are bundled even when they're listed, and nothing warns about it.
- **An app's own modules:** calling one works in `instrumentation.ts`. In a page and a Route Handler it fails with "The app has two copies of module waitlist". Comparing IDs instead of the objects fixed that in a patched copy.
- **Admin screens:** Next.js compiles whatever a module's `admin` loader points to. A screen with `useState` in an app's own module stops the build. A Turbopack comment inside the loader keeps the screen out.
- **Building:** `next build` loads `def9.config.ts` in several processes and never calls `register()`. `NEXT_PHASE` tells code that it's building.
- **Editing:** in `next dev`, Def9 on `globalThis` runs its old code until the server restarts.
- **Stopping:** Next.js finishes open requests and `after()`, then exits without waiting for the app's own `SIGTERM` handler.
- **Files:** `output: "standalone"` leaves out the app's `migrations` folder and the built admin. Def9 then starts without the app's tables and says nothing. `outputFileTracingIncludes` adds both.

What this means for Def9, still to be decided:

- How a page names the app's own module: by its ID, or another way. Comparing IDs would no longer catch two versions of one package.
- How an app's own admin screens stay out of Next.js's build, without the module knowing about Next.js.
- Whether Def9 starts in `register()` or on first use, and how it notices edits.
- Who finishes running jobs when one server stops.
- What a `withDef9()` in `next.config.ts` sets by itself: the packages, the files, and perhaps `register()`.

Most of this was run, with Next.js 16.5.3 and Def9 0.4.0. Everything about Vercel was only read. Not tried: pnpm, Yarn, Bun and webpack, the real admin inside Next.js, and what visitors get when `register()` fails.

Full findings and sources: [How Next.js loads and runs server code](https://github.com/bosquejun/def9/blob/research/nextjs-server-code/.scratch/nextjs/research/01-server-code.md).
