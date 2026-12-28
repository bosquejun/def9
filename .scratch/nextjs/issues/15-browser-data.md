# How data gets from the server to TanStack Query in the browser

Type: grilling
Status: resolved
Blocked by: 11

## Question

When a page needs live data in the browser, how does a list that the server already loaded get there without loading it again?

- **When to use it at all:** which pages need TanStack Query, and which are better off with Server Components alone?
- **Loading on the server:** [the client's query options](../../../packages/client/src/query/options.ts) send a request over HTTP. On the server the same options should call the operation directly, as the visitor. Does that go through a `fetch` of its own, or some other way?
- **Keys:** the server and the browser have to agree on them, and the organization is part of them.
- **Who writes the code:** does `@def9/nextjs` offer a component, or do the docs show TanStack Query's own pieces?
- **After a change,** the browser's cache and Next.js's both hold old data. What clears both?
- **Client Components also render on the server.** What happens when one runs a query there, without the visitor's cookie?
- **`@def9/client` stays free of React,** so where does anything that needs React go?

## Answer

With the typed client on both sides, and TanStack Query's own React pieces. Decided with the developer on 28 December 2026.

- **When:** only for data that the browser keeps updating without a new page, such as a live list, endless scrolling or a complex table. Other pages use [the page's own reads](11-reading.md#answer). The admin stays as it is.
- **On the server,** the client gets `def9.fetch`. It hands the request to Def9's REST adapter inside the app, as the visitor and without the network. The keys and the JSON are then the same as in the browser, dates included. These reads don't count towards rate limits.
- **To the browser:** TanStack Query's `HydrationBoundary`, which the docs show. Def9 has no component for it, and `@def9/client` stays free of React.
- **Client Components** also render on the server, where they have no cookie to send. A query that the page didn't load first waits for the browser.
- **After a change,** Def9 clears Next.js's cache on the server, and the client refreshes its own queries in the browser. A screen that mixes both needs one line: `router.refresh()` after a change by the client, or `invalidateQueries()` after a Server Action.

Nothing was run.
