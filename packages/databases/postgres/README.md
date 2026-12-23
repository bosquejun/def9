# @def9/postgres

Keeps a [Def9](https://def9.dev) app's data in Postgres. It also runs migrations and stores background jobs, so they survive a restart. Modules and their migrations work the same as on SQLite.

```sh
npm install @def9/postgres
```

## Use it

```ts
// src/def9.config.ts
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import { postgres } from "@def9/postgres"

export default defineConfig({
  framework: fastify(),
  database: postgres(),
  modules: [auth()],
})
```

Set `DEF9_POSTGRES_URL` to the address of the database, such as `postgres://user:password@localhost:5432/app`.

An app still runs on one server at a time, and Def9 doesn't move data from SQLite to Postgres.

## Read more

- [Postgres](https://def9.dev/docs/postgres)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
