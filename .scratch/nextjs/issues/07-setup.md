# What someone writes to put Def9 in a Next.js app

Type: grilling
Status: resolved
Blocked by: 01, 04

## Question

Which files does an app get, what is in them, and what does the package offer? Decide by writing [the three app pages and the admin](../map.md#notes) in two or three shapes and comparing them.

- **The config:** does `def9.config.ts` say `framework: nextjs()`, or leave `framework` out? Def9 starts Fastify but Next.js starts Def9, so [today's contract for a host framework](../../../packages/def9/src/app/providers.ts) doesn't fit.
- **The app's files:** a route for the API, `instrumentation.ts`, `proxy.ts` and `next.config.ts`. The admin [needs no route](05-serving-the-admin.md#answer), only a wrapper in `next.config.ts` and a built folder that Git ignores. Which are needed, and which could a wrapper such as `withDef9()` add by itself? It could also keep Def9's packages out of the bundle, list the files that a deployment needs, and [add a `register()`](https://nextjs.org/docs/app/api-reference/config/next-config-js/instrumentationInject), so that nobody has to write [the check that `instrumentation.ts` needs](22-edge-runtime.md#answer). Next.js finds routes by file name, while Def9 [loads no files by naming convention](../../../docs/def9/philosophy.md#4-explicit-over-magic).
- **The package:** one `@def9/nextjs`, or several? Which entry points does it have for `next.config.ts`, the server and the browser? Which of them may import React, so that [the rule in AGENTS.md](../../../AGENTS.md) can be rewritten exactly? The part that uses Next.js's cache [has to be bundled](02-cache-in-a-library.md#answer), while Def9's other packages stay outside.
- **Where modules live:** in `src/modules/` as today, or somewhere else? Not every Next.js project has a `src/` folder.
- **Naming the app's own module:** a page that imports one holds [a second copy](01-server-code.md#answer), which Def9 refuses today. Does Def9 compare IDs instead, or does a page name the module another way? Comparing IDs no longer catches two versions of one package. Finding a module by name also hides its code from [Next.js's cache key](02-cache-in-a-library.md#answer), so new code can get the old code's answers.
- **The words:** the [lexicon](../../../docs/def9/lexicon.md#platform) says that an adapter is set in the config. It also keeps "Integration" for a package `@def9/client-*` that doesn't exist. What becomes of both?

## Answer

One `def9` object, made from the config in a file of the app's own. Decided with the developer on 28 December 2026.

```ts
// src/def9.config.ts
export default defineConfig({
  framework: nextjs(),
  database: postgres(),
  modules: [auth(), changelog()],
})

// src/def9.ts
export const def9 = createDef9(config)

// next.config.ts
export default withDef9({ cacheComponents: true })

// src/app/api/[...path]/route.ts
export const { GET, POST, PATCH, PUT, DELETE } = def9.handlers
```

- **The config names the framework.** `framework: nextjs()` is explicit, even though Next.js starts Def9 and not the other way round. The developer chose this over leaving the line out.
- **So the contract for a host framework gets two kinds:** one that Def9 starts, such as Fastify, and one that starts Def9, such as Next.js. The core knows the two kinds, not Next.js itself.
- **A mismatch is an error.** `createDef9()` stops when the config names another framework or none. Starting an app with `framework: nextjs()` outside Next.js stops too, and says to use Next.js's own commands.
- **A page passes the module,** as `app.api(module)` does today, such as `def9.api(projects).listProjects()`. [How an app page reads data as its visitor](11-reading.md) decides the names of these calls.
- **Modules are compared by ID,** not by object. The installed copy does the work. When the page's copy asks for an operation that the installed one doesn't have, the error says that their versions differ.
- **Files:** only the four above. `withDef9()` takes care of the packages outside the bundle, the admin and the migration files. There's no `proxy.ts`. [When Def9 starts, reloads and stops](08-lifecycle.md) decides about `instrumentation.ts`.
- **One package,** `@def9/nextjs`, with an entry for the server and `/config` for `next.config.ts`. The CLI and `next.config.ts` load `def9.config.ts` outside Next.js's build, so `nextjs()` must not import Next.js. A cache or browser entry waits for its own ticket.
- **React:** only this adapter may use it. `@def9/fastify`, the core, the CLI and `@def9/client` stay free of it.
- **Modules** live in `src/modules/`, or in `modules/` when the project has no `src/`.
- **Words:** `@def9/nextjs` is an Adapter. "Integration" leaves the lexicon, because its package doesn't exist.

The code is a draft, and nothing was run.
