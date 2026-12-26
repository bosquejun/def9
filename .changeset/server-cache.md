---
"@def9/core": patch
"@def9/redis": patch
"@def9/upstash": patch
"@def9/cli": patch
---

Cache slow results in your services. Define a cache with `defineCache()`, then call `cache.remember()` to reuse a value and `cache.delete()` to drop one that changed. Values are kept in memory unless you set `cache: { store }` in the config. The new `@def9/redis` package keeps them in Redis or Valkey, and `@def9/upstash` in Upstash.
