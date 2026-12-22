# @def9/fastify

Serves a [Def9](https://github.com/bosquejun/def9) app with [Fastify](https://fastify.dev). Every app made with `npx @def9/cli create` already has it.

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

- [Fastify](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/fastify.mdx)
- [Deploy an app](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/deploy.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
