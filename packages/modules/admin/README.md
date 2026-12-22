# @def9/admin

An admin for the people who run your [Def9](https://github.com/bosquejun/def9) app. Its screens come from the modules you install: accounts, roles and API keys from auth, members and invites from organizations, and whatever you add for your own.

```sh
npx def9 add admin
```

Then open `http://localhost:39490/admin` and sign in. Only people with the `admin:access` permission can open it.

## Use it

```ts
// src/def9.config.ts
import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [auth(), admin()],
})
```

To write screens for your own module, use [`@def9/admin-kit`](https://www.npmjs.com/package/@def9/admin-kit).

## Read more

- [Admin guide](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28modules%29/admin/index.mdx)
- [Add your own screens](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28modules%29/admin/screens.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
