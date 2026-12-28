# How an app page reads data as its visitor

Type: grilling
Status: open
Blocked by: 04, 07, 08

## Question

What does someone write in a Server Component to call an operation as the person looking at the page? Decide by writing [the pricing, changelog and dashboard pages](../map.md#notes) in two or three shapes.

- **The call:** [in-process calls](../../../packages/def9/src/server/api.ts) run as a given user, or as the system with a reason. What does "as whoever sent this request" look like, typed from the contract?
- **As nobody:** pricing and the changelog are the same for everyone. How does a page say that it doesn't look at the visitor, so that it can be prebuilt?
- **Who it is:** from the session cookie only, or from an API key too? How is it looked up once for a whole page?
- **When it fails:** do "not found", "not signed in" and "not allowed" throw, come back as a value, or turn into Next.js's own pages? `unauthorized()` and `forbidden()` are [still experimental](https://nextjs.org/docs/app/api-reference/config/next-config-js/authInterrupts).
- **The same query twice** on one page: does it run twice? React's `cache()` prevents that in a page, and does nothing in a Route Handler.
- **The clock:** Next.js [stops a page that calls `new Date()`](https://nextjs.org/docs/messages/blocking-prerender-current-time) before it has read request data or other uncached data. That reaches modules' services too, such as one that lists entries published before now. [`io()`](02-cache-in-a-library.md#answer) before the call fixes it, inside `<Suspense>`, but throws in an `after()` that a page started. Does Def9 call it before every uncached operation?
- **Rate limits:** in-process calls [skip them](../../../docs/def9/security.md). Should a page's calls count for its visitor?
- **What comes back:** is it the same as what the API sends, dates included, and can all of it go to a Client Component?
- **On an Edge page:** is it the same call, or the typed client? That depends on [What Def9 does on the Edge runtime](23-edge-support.md).
- **Outside pages:** metadata, sitemaps, `generateStaticParams` and an app's own Route Handlers.
