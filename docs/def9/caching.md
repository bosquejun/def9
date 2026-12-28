# Caching

A module defines a **cache** with `defineCache()` and uses it from its services. The app chooses where values live. See [Caching](../../apps/docs/content/docs/%28guide%29/caching.mdx) for usage and options.

## What the core owns

A store keeps text under a key for a time. Everything else is in [the core](../../packages/def9/src/cache/cache.ts), so every store behaves the same:

- **Keys** are `<prefix>cache:<module>:<name>:<hash>`. The hash covers the tenant and the key, so personal data never reaches the store as a key, and parts of a key can't run together.
- **Values** go through `z.encode()` and JSON on the way in, and `z.decode()` on the way out. A first call returns the decoded copy too, so a value that JSON changes fails on the first call and not on a later one. A stored value that no longer fits the schema counts as missing.
- **One load per key** in each process. Callers that share it each get their own copy. Processes don't wait for each other.
- **Deleting during a load** stops that process from storing the result. Another process may still store an old value, which is why `ttl` is required.
- **Transactions.** `remember()` neither reads nor stores inside `transaction()`, because it would share changes that may be rolled back. `delete()` waits for the commit.
- **Tenants.** In a tenant operation, a cache without `tenant` throws. Adding the tenant silently would make `delete()` from a job miss, and leaving it out silently would leak.
- **Failures.** An error, or no answer within a second, is logged and counts as a miss. A store that can't open stops startup.

Only services use a cache. Responses aren't cached by operation, because what a caller gets can depend on permissions, policies and the tenant.

## Stores

| Store            | Package         | Notes                                                                                                                           |
| ---------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `memoryCache()`  | `@def9/core`    | The default. Each process has its own, up to 10,000 values                                                                      |
| `redisCache()`   | `@def9/redis`   | One connection, through `@redis/client`. Fails at once while disconnected, and reconnects on its own. Clusters aren't supported |
| `upstashCache()` | `@def9/upstash` | One HTTPS request per command, with `fetch` and no client library                                                               |

The packages are named after the service, not the cache, so each can also hold other stores, such as [rate limit counters](security.md#where-counts-are-kept).

`@def9/redis` also reaches Upstash, through its `rediss://` address, and suits a long-running server better. `@def9/upstash` is for hosts that can't hold a connection open.

## Writing a store

A store implements `CacheProvider` from `@def9/core/adapters`. Run [the shared tests](../../packages/def9/tests/support/cache-store.ts) against it. `bun run test:redis` runs them against Redis and an HTTP server that answers like Upstash, both in Docker.
