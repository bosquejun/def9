# @def9/organizations

Teams for [Def9](https://def9.dev) apps, with members, invites and roles. Modules that support tenants keep each organization's data apart from everyone else's.

It needs [`@def9/auth`](https://www.npmjs.com/package/@def9/auth).

```sh
npx def9 add organizations
```

If your app already has data, read [Adopt existing data](https://def9.dev/docs/organizations/adopt) first.

## Use it

```ts
// src/def9.config.ts
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import organizations from "@def9/organizations"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [auth(), organizations()],
})
```

## Read more

- [Organizations guide](https://def9.dev/docs/organizations)
- [Members and invites](https://def9.dev/docs/organizations/members)
- [Keep data apart](https://def9.dev/docs/organizations/tenants)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
