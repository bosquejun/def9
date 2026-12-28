# What Def9 does on the Edge runtime

Type: grilling
Status: closed
Blocked by: 01, 06, 22

## Question

The developer wants Def9 to support the Edge runtime next to Node.js. What does an app that uses it get?

- **How much runs there:** Edge pages and routes [can call the app's API today](22-edge-runtime.md#answer), while the API stays on Node.js. That needs no change in the core. Def9 itself also ran there, once six parts were replaced. Does Def9 support the first, or both?
- **The database, if Def9 runs there:** Postgres over WebSockets, with one connection for each request, takes an adapter of its own. Nobody has tried Def9's transactions on it. Who tries it first, and with which provider?
- **Which apps:** one with Edge pages or routes [can't turn on Cache Components](https://nextjs.org/docs/app/guides/migrating-to-cache-components#runtime--edge). An Edge page renders for each request, but can still cache data in the older ways. Node.js pages in the same app can still be prebuilt. Does Def9 support those older ways, or leave them to the app's author?
- **What works there:** reading, changing data, signing in, organizations, jobs and the admin. When someone uses a part that can't run on Edge, do they find out while building, at startup or on the first call? Today some parts fail there without a word: the app's own migrations are skipped, and each route counts rate limits by itself.
- **What it may cost everyone else:** may the core change for Edge, if apps on Node.js see no difference? A package can ship other files for Edge. Def9's design already names [Workers](../../../docs/def9/architecture.md#framework-agnostic-core) as a later host, with similar limits.
- **For how long:** the next major version of Next.js [turns Cache Components on for every app](https://nextjs.org/docs/app/api-reference/config/next-config-js/partialPrefetching). Nobody says when Edge itself goes. What does Def9 promise about it after that?

## Answer

Out of scope. Def9 doesn't support the Edge runtime.

Supporting it came from the idea that Next.js on Vercel runs on Edge. It runs on Node.js, in functions that start on demand, so normal hosting on Vercel doesn't need Edge. The developer ruled it out on 28 December 2026. The plan also requires Cache Components, which can't be used in an app with Edge pages.
