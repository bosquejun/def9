# @def9/fastify

Serves a [Def9](https://def9.dev) app with [Fastify](https://fastify.dev). Every app made with `npx @def9/cli create` already has it.

```sh
npm install @def9/fastify
```

## Use it

```ts
// src/def9.config.ts
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [auth()],
})
```

The app listens on `http://127.0.0.1:39490`. Change that with `DEF9_HOST` and `DEF9_PORT`.

## Read more

- [Fastify](https://def9.dev/docs/fastify)
- [Deploy an app](https://def9.dev/docs/deploy)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
