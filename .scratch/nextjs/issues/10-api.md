# How Next.js serves the API

Type: grilling
Status: resolved
Blocked by: 06, 07

## Question

[The REST adapter](../../../packages/http/src/rest/adapter.ts) answers a plain request with a web `Response`, so one Route Handler could serve every operation. What has to be decided around it?

- **Addresses:** `/api/v1`, the health check and the API reference sit next to an app's own `/api` routes. What happens on a clash? Does an unknown address get Def9's JSON error or Next.js's page?
- **Protections:** [security headers, the origin check, the hostname check and CORS](../../../docs/def9/security.md#browser-requests) are rules in `@def9/http` that an adapter applies. Do they cover only the API, or app pages too? [The shared tests](../../../packages/http/tests/support/host-protection.ts) have to pass.
- **The visitor's address:** sign-in limits count by it. Which header does the adapter trust, on Vercel and on one server [behind a proxy](../../../docs/def9/security.md#behind-a-proxy)?
- **Webhooks** need the exact body that was sent.
- **The API reference** page lives in the Fastify adapter. Does Next.js get it, and where does its code go?
- **Leaving it out:** can an app that uses Def9 only in its own pages go without the API? The admin needs it.
- **Pages that call this API over HTTP** with the typed client: [that works today](22-edge-runtime.md#answer). How does a page learn the app's own address, when a forged header can send the visitor's session somewhere else? Whose address do rate limits count, the visitor's or that of the server that renders the page?
- **Preview deployments** each have their own address. Does anything here expect a fixed one?

## Answer

One Route Handler, `src/app/api/[...path]/route.ts`, answers for everything that Def9 serves. Decided with the developer on 28 December 2026.

- **Addresses:** the operations at `/api/v1`, the health check at `/api/health` and the API reference at `/api/docs`. The app's own routes win, because Next.js prefers a more specific one. An unknown address under `/api` gets Def9's JSON error.
- **Leaving it out** is allowed. The admin and the typed client need it.
- **Protections:** the API and the admin get all of them. App pages get the basic security headers from `withDef9()`, which the app can override. They get no strict content policy, because it could break the app's own scripts.
- **The visitor's address:** on Vercel, Def9 trusts `x-forwarded-for`, which Vercel overwrites. On one's own server, Next.js [keeps whatever address the caller claims](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/base-server.ts), so the app names the proxies it trusts. Until it does, all visitors share one limit, and the log warns.
- **Webhooks** get the exact body, read from the `Request`.
- **The API reference** is part of the Fastify adapter today, so its code moves to where both adapters can use it.
- **Pages** call operations directly, so none has to learn the app's own address.
- **Preview deployments** work without a fixed address, as long as the API and the pages share one. An address registered with Google, GitHub or Stripe is for [What an app on Vercel has to set up](20-vercel-setup.md).

Nothing was run for this decision. The line in Next.js that keeps the caller's address was read in 16.5.3.
