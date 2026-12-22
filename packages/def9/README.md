# @def9/core

Def9 (pronounced "define") is a TypeScript framework of installable full-stack features. A feature is called a **module**. Each one brings its own API, database tables, permissions and, if you want them, admin screens. You install the modules you need and write the ones that make your app different.

## Start an app

You need Node 24 or newer.

```sh
npx @def9/cli create my-app
cd my-app
npm run dev
```

A new app has accounts and sign-in, on Fastify and SQLite. Its config chooses all three:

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

## Write a module

A contract describes a module's data and operations with [Zod](https://zod.dev). The server checks every request against it, and the typed client uses the same file.

```ts
// src/modules/waitlist/contract.ts
import {
  defineContract,
  defineEntity,
  definePermissions,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import { z } from "zod"

export const permissions = definePermissions({
  entries: { read: { label: "Read", description: "View waitlist addresses" } },
})

export const Entry = defineEntity({
  idPrefix: "wle",
  schema: { email: z.email() },
})

export const contract = defineContract({
  entity: Entry,
  permissions,
  operations: {
    join: mutation({
      path: "/join",
      auth: "public",
      rateLimit: { max: 10, window: "1m", by: "ip" },
      input: z.object({ email: z.email("Enter a valid email address") }),
      output: successOutput,
    }),
    list: query({
      path: "/",
      auth: permissions.entries.read,
      paginate: true,
    }),
  },
})
```

[The tutorial](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/waitlist.mdx) adds the table, the service and the handlers.

## Read more

- [Install Def9](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/install.mdx)
- [Build a waitlist module](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/waitlist.mdx)
- [How it works](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28guide%29/architecture.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
