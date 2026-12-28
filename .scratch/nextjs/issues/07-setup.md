# What someone writes to put Def9 in a Next.js app

Type: grilling
Status: open
Blocked by: 01, 04, 23

## Question

Which files does an app get, what is in them, and what does the package offer? Decide by writing [the three app pages and the admin](../map.md#notes) in two or three shapes and comparing them.

- **The config:** does `def9.config.ts` say `framework: nextjs()`, or leave `framework` out? Def9 starts Fastify but Next.js starts Def9, so [today's contract for a host framework](../../../packages/def9/src/app/providers.ts) doesn't fit.
- **The app's files:** a route for the API, `instrumentation.ts`, `proxy.ts` and `next.config.ts`. The admin [needs no route](05-serving-the-admin.md#answer), only a wrapper in `next.config.ts` and a built folder that Git ignores. Which are needed, and which could a wrapper such as `withDef9()` add by itself? It could also keep Def9's packages out of the bundle, list the files that a deployment needs, and [add a `register()`](https://nextjs.org/docs/app/api-reference/config/next-config-js/instrumentationInject), so that nobody has to write [the check that `instrumentation.ts` needs](22-edge-runtime.md#answer). Next.js finds routes by file name, while Def9 [loads no files by naming convention](../../../docs/def9/philosophy.md#4-explicit-over-magic).
- **The package:** one `@def9/nextjs`, or several? Which entry points does it have for `next.config.ts`, the server and the browser? Which of them may import React, so that [the rule in AGENTS.md](../../../AGENTS.md) can be rewritten exactly? The part that uses Next.js's cache [has to be bundled](02-cache-in-a-library.md#answer), while Def9's other packages stay outside.
- **Where modules live:** in `src/modules/` as today, or somewhere else? Not every Next.js project has a `src/` folder.
- **Naming the app's own module:** a page that imports one holds [a second copy](01-server-code.md#answer), which Def9 refuses today. Does Def9 compare IDs instead, or does a page name the module another way? Comparing IDs no longer catches two versions of one package. Finding a module by name also hides its code from [Next.js's cache key](02-cache-in-a-library.md#answer), so new code can get the old code's answers.
- **The words:** the [lexicon](../../../docs/def9/lexicon.md#platform) says that an adapter is set in the config. It also keeps "Integration" for a package `@def9/client-*` that doesn't exist. What becomes of both?
