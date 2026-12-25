# @def9/upstash

Keeps a [Def9](https://def9.dev) app's cached values in Upstash Redis, over HTTPS, so they survive a restart.

```sh
npm install @def9/upstash
```

## Use it

```ts
// src/def9.config.ts
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"
import { upstashCache } from "@def9/upstash"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  cache: { store: upstashCache() },
  modules: [auth()],
})
```

Set `DEF9_UPSTASH_URL` and `DEF9_UPSTASH_TOKEN` to the REST URL and token of the database.

On a normal server, [`@def9/redis`](https://www.npmjs.com/package/@def9/redis) with the database's `rediss://` address is usually faster. Choose this package when the app can't keep a connection open.

## Read more

- [Caching](https://def9.dev/docs/caching)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
