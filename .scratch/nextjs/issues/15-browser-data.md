# How data gets from the server to TanStack Query in the browser

Type: grilling
Status: open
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
