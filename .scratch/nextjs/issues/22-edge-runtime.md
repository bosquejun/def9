# What the Edge runtime allows, and what Def9 needs there

Type: research
Status: resolved

## Question

Def9 has to support the Edge runtime next to Node.js. What can still use it in Next.js 16.5, and what stops Def9 from working there?

- **Where Edge is left:** pages, Route Handlers, `middleware.ts` and `instrumentation.ts`, with and without Cache Components. What do Next.js and Vercel say about when it goes away?
- **Calling the app's API from Edge:** does [`@def9/client`](../../../docs/def9/client.md) work there as it is, typed and with the visitor's cookie passed on? How does a page reach its own app, also on a protected preview, and what does the extra request cost?
- **Running Def9 itself on Edge:** everything is bundled there, while Def9's packages [only work outside the bundle](01-server-code.md#answer). What stops the core, `@def9/http` and the official modules? The core reads files, loads some by path, and uses `node:crypto` and `AsyncLocalStorage`. What could replace each, and how big may the code be on Vercel?
- **Postgres:** which drivers work over HTTP or WebSockets, and with which providers? Do they support what [Def9's transactions](../../../packages/databases/postgres/src/transactions.ts) need: several steps, `serializable`, and trying again?
- **Passwords:** what can check a hash that [Node.js's `scrypt`](../../../packages/modules/auth/src/server/passwords/hasher.ts) made, and how long does it take?
- **Time and place:** how long may a request run, and can work go on after the response? Edge runs near the visitor by default, and far from the database. What does that do to a page with several queries?
- **What others did:** how Auth.js, Better Auth, Payload, Prisma and Drizzle support Edge, and whether any gave it up.

Where the docs leave something open, try it in a throwaway app. Say for each answer whether it was run or only read.

## Answer

An Edge page can call the app's API today, with the typed client and the visitor's session. Def9 itself can be made to run on Edge, but its Postgres transactions there are unproven.

- **Calling the API:** `@def9/client` ran with its types on an Edge page and in an Edge route, next to Node.js ones in the same app. The page passes on the visitor's `cookie` header. Cookies that the API sets reach the browser only if something copies them.
- **The app's address:** on one server it has to be a setting. When a page takes it from the request, a forged `X-Forwarded-Host` header sends the visitor's session cookie to another address. On Vercel, the docs say to use the incoming request's origin, which also works on protected previews.
- **`instrumentation.ts`, in every app:** Turbopack builds it for Edge too, even when nothing else uses Edge. Importing Def9 at the top of the file stops the build. `if (process.env.NEXT_RUNTIME === "nodejs")` around the import fixes that. `serverExternalPackages` does nothing for Edge.
- **Def9 itself** started on Edge after six things were replaced in a copy: the auth module's `admin` loader, `node:crypto`, reading files, `process.cwd()`, the database, and a check in `@def9/http` that refused every JSON body. Such a route came to between 274 and 361 KB. Vercel allows 1 MB on Hobby and 2 MB on Pro.
- **Postgres** needs a driver over WebSockets, such as Neon's, with one connection for each request. Drivers over HTTP can't run Def9's transactions.
- **Passwords:** `@noble/hashes` checks existing hashes about as fast as Node.js, but holds up everything else on that thread.
- **What fails quietly:** the app's own migrations are skipped, because Def9 can't list the folder. And every Edge route has its own memory, so rate limits, caches and jobs kept there don't add up.
- **Caching:** cached `fetch` results, `unstable_cache` and clearing by tag work on Edge pages. Node.js pages share the `fetch` results. The page itself is never cached.
- **How long it lasts:** nobody gives a date for removing Edge. The next major version turns Cache Components on for every app, and Edge doesn't work with them.

What this means for Def9, still to be decided:

- **Whether Edge pages only call the API, or Def9 runs there too.** The first needs no change in the core.
- **Whether Def9's packages ship other files for Edge,** so that apps on Node.js keep today's code.
- **What Def9 promises** after Next.js 16.

Most of this was run on one computer, with Next.js 16.5.3 and Def9 0.4.0. The calls to the API, the forged address, the JSON check, the shared `fetch` results and the password hashes were run again. So was the failing build, this time with Cache Components on, both without the admin's packages and with them. Everything about Vercel, database drivers and Edge's future was only read. Not tried: a real Postgres from Edge.

Full findings and sources: [What the Edge runtime allows, and what Def9 needs there](https://github.com/bosquejun/def9/blob/research/nextjs-edge-runtime/.scratch/nextjs/research/22-edge-runtime.md).
