# How an app page reads data as its visitor

Type: grilling
Status: resolved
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
- **Outside pages:** metadata, sitemaps, `generateStaticParams` and an app's own Route Handlers.

## Answer

A page calls an operation as its visitor unless it says otherwise. Decided with the developer on 28 December 2026.

```tsx
// Dashboard: as the person viewing the page
const { data: projects } = await def9.api(projectsModule).listProjects()

// Pricing: the same for everyone, so it can be prebuilt
const { data: plans } = await def9.api(billing).asPublic().listPlans()
```

- **The rule is the one `ctx.api()` has:** inside a request the caller is known, and outside one the code names it. So `.as(user)` and `.asSystem(reason)` stay for scripts. The developer chose this over naming the visitor in every call.
- **`.asPublic()`** never looks at the visitor. It offers only operations with `auth: "public"`, and anything else is a type error.
- **Forgetting it** makes that part of the page load on every request, and nothing warns. In a cached function Next.js throws, and Def9's message then suggests `.asPublic()`.
- **The visitor** is whoever the API would see for the same request: the session cookie, an API key and the chosen organization. Def9 looks it up once per page.
- **A failed call** throws the same `Def9Error` as today. One helper turns "not found" into Next.js's 404 page, and "not signed in" into a visit to a sign-in page that the app names. "Not allowed" shows the app's error page, because `forbidden()` is still experimental.
- **The same query twice** on a page runs once, for that request only. This never applies to mutations.
- **Rate limits** don't count these calls, as with every other call inside the app. The docs say that a public page with an expensive query needs a cache or its own protection.
- **The clock and SQLite:** Def9 calls `io()` for calls that aren't cached. The author adds `<Suspense>`, and the error for a missing one names the operation.
- **Results** are those of the API, except that dates are `Date` objects.
- **Elsewhere:** the same calls work in metadata and in the app's own Route Handlers. Sitemaps and `generateStaticParams` use `.asPublic()`.

The code is a draft, and nothing was run.
