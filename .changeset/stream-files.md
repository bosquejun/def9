---
"@def9/http": minor
"@def9/fastify": minor
"@def9/client": minor
---

Use `upload()` and `download()` from `@def9/http/routes` to stream files through Fastify or Next.js with the same access checks and rate limits as other operations. Set `maxBytes` per upload and `requestTimeoutSeconds` on Fastify for slow connections. Call these routes with Fetch. The JSON client omits them.
