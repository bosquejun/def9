---
"@def9/core": patch
"@def9/http": patch
"@def9/fastify": patch
---

Call your API from a frontend on another address. Name it in `security.allowedOrigins` and set `security: { cors: true }`, and browsers may call the app from it, with cookies. CORS stays off by default. An origin with a wildcard, which never matched anything, now stops the app at startup.

If you mount Def9 on your own Fastify server, `protectFastify()` adds the security headers, the hostname check and CORS. Framework adapters get the same rules from `createHostProtection()` in `@def9/http`.
