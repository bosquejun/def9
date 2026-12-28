# How Next.js serves the API

Type: grilling
Status: open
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
