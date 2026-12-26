# @def9/auth

Accounts for [Def9](https://def9.dev) apps: sign-in with a password, Google or GitHub, sessions, roles, permissions and API keys. Every app made with `npx @def9/cli create` already has it. In a project without it:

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

Every option has a default, so `auth()` is enough to start. Nobody can sign up or in until you [create the first admin](https://def9.dev/docs/install#create-your-admin-account).

Browser code imports `@def9/auth/contract` and `@def9/auth/client`, which contain no server code.

## Read more

- [Auth guide](https://def9.dev/docs/auth)
- [Google and GitHub](https://def9.dev/docs/auth/google-and-github)
- [Permissions](https://def9.dev/docs/permissions)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
