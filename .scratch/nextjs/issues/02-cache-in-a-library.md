# What a library can do with Next.js's cache

Type: research
Status: resolved

## Question

What can a package such as `@def9/nextjs` do with Cache Components for an app, and what has to be in the app's own code?

- **Where the directive works:** does `"use cache"` work in an npm package that `tsc` compiled, or only in the app's source? Can a package offer a function that the app calls inside its own `"use cache"` function?
- **Inside a cached function:** can a package call `cacheTag()` and `cacheLife()`, query a database over its own connection, and read what it keeps per request in `AsyncLocalStorage`? Can it tell that it's running inside a cached function, so that it could refuse to read a visitor's data there?
- **The key:** which arguments, closures and build details end up in it? What is stored as plain text, and where?
- **What survives:** errors with a class and a code, dates, `undefined` and long lists. What happens when a cached function throws?
- **The kinds of cache:** `"use cache"`, `"use cache: remote"`, `"use cache: private"`, React's `cache()` and a handler of its own in `cacheHandlers`. Where does each keep its data on Vercel and on one server, and for how long?
- **SSG, ISR and SSR:** under Cache Components, which code makes a page prebuilt, cached with a lifetime, or rendered for each request? Include `generateStaticParams`, metadata and sitemaps that read from a database, and what makes the build fail.
- **What goes wrong:** known bugs, and mistakes that would show one visitor another's data.

Where the docs leave something open, try it in a throwaway app. Say for each answer whether it was run or only read.

## Answer

Next.js's cache can hold Def9's results, and a package can supply almost everything for that. The evidence favors `"use cache"` in the app's own code, with the read, tags, lifetimes and refusals in `@def9/nextjs`.

- **Where it works:** also in a compiled npm package, as long as Next.js bundles it. Outside the bundle the directive is ignored without an error, and `cacheTag()` throws. A bundled adapter can call a core that stays outside.
- **What a package can cache:** its own functions, not one that the app hands it.
- **Inside a cached function:** `AsyncLocalStorage` is empty, without an error. Next.js refuses `cookies()` there, through any helper. `cacheTag()` without tags tells a package that it's inside.
- **The key** holds arguments and closures as plain text, and so do tags.
- **Errors** aren't stored. On a request in production they lose their class, code and message.
- **Prebuilt pages:** one that reads SQLite without a cache is built once and never changes, and nothing warns about it. With a database over a network, the build fails instead. Either way the read belongs inside `<Suspense>`, so that only that part renders for each request. For SQLite and the clock, `<Suspense>` isn't enough: they also need `await io()` before the read.
- **On Vercel,** `"use cache"` on a request lives in one copy's memory. `"use cache: remote"` is shared by a region.
- **What the build misses:** a cached function that reads the visitor, but only runs on a request, passes `next build`. If a helper swallows the error, production shows the signed-out version and logs nothing.

What this means for Def9, still to be decided:

- **Who writes the directive.** A cached function in the package that finds an operation by its name can serve old code's answers after a deployment.
- **Whether Def9 calls `io()`** before every uncached operation.
- **How errors come back:** as values, or with a code in `digest`, which survives.
- **What a cached call's input may contain.**
- **What stops a cached function that reads the visitor** before it's released.

Most of this was run, with Next.js 16.5.3, and the main claims were run again in a separate app. Everything about Vercel was only read. Not tried: Def9 itself in a page, a real Postgres, and Server Actions.

Full findings and sources: [What a library can do with Next.js's cache](https://github.com/bosquejun/def9/blob/research/nextjs-cache-in-a-library/.scratch/nextjs/research/02-cache-in-a-library.md).
