# @def9/sqlite

Keeps a [Def9](https://github.com/bosquejun/def9) app's data in SQLite. It also runs migrations and stores background jobs, so they survive a restart. Every app made with `npx @def9/cli create` already has it.

```sh
npm install @def9/sqlite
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

The database is the file `.data/app.sqlite`. Set `DEF9_SQLITE_PATH` to keep it somewhere else.

## Read more

- [SQLite](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/sqlite.mdx)
- [Back up and restore](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/backup.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
