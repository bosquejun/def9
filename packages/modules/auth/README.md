# @def9/auth

Accounts for [Def9](https://github.com/bosquejun/def9) apps: sign-up and sign-in, sessions, roles, permissions and API keys. Every app made with `npx @def9/cli create` already has it. In a project without it:

```sh
npx def9 add auth
```

## Use it

```ts
// src/def9.config.ts
import auth, { bearer, session } from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [
    auth({
      signUp: false,
      passwords: { minLength: 12 },
      strategies: [session({ ttlDays: 7 }), bearer()],
    }),
  ],
})
```

Every option has a default, so `auth()` is enough to start. Nobody can sign up or in until you [create the first admin](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/install.mdx#create-your-admin-account).

Browser code imports `@def9/auth/contract` and `@def9/auth/client`, which contain no server code.

## Read more

- [Auth guide](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28modules%29/auth.mdx)
- [Permissions](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/permissions.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
