# @def9/redis

Keeps a [Def9](https://def9.dev) app's cached values in Redis or Valkey, so they survive a restart.

```sh
npm install @def9/redis
```

## Use it

```ts
// src/def9.config.ts
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"
import { redisCache } from "@def9/redis"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  cache: { store: redisCache() },
  modules: [auth()],
})
```

Set `DEF9_REDIS_URL` to the address of the server, such as `redis://localhost:6379`.

## Read more

- [Caching](https://def9.dev/docs/caching)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
