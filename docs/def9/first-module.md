# Build a waitlist module

Start in an initialized Def9 app with SQLite and auth. Work in a disposable project with a fresh database. This example collects addresses for one app-wide launch list. It sends no email. The public endpoint returns the same response for new and existing addresses. Only a caller with the waitlist read permission can view entries.

## Define the public contract

Create `src/modules/waitlist/contract.ts`. The entity describes a stored entry. Use the action path `/join` because the operation returns only a success object. A POST on the collection itself expects a new record ID for the Location header. The read operation has a separate permission.

```ts
import { defineContract, defineEntity, definePermissions, mutation, query, successOutput } from "def9"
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
      input: z.object({
        email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
      }),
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

## Register lazy loaders

Create `src/modules/waitlist/index.ts`. Browser code should import only the contract. Keep server loaders on the module root.

```ts
import { defineModule } from "def9"
import { contract } from "./contract.ts"

const waitlist = defineModule({
  id: "waitlist",
  contract,
  migrations: () => import("./server/migrations.ts"),
  server: () => import("./server/handlers.ts"),
})
export default waitlist
```

## Persist the data

Create `src/modules/waitlist/server/migrations.ts`. Def9 applies the module's migrations in their own ledger. Keep the table name fixed after release.

```ts
import { addEntityColumns, type Migration } from "def9/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema.createTable("waitlists")
        .$call(addEntityColumns)
        .addColumn("email", "text", column => column.notNull().unique())
        .execute()
    },
  },
}
export default migrations
```

Create `src/modules/waitlist/server/services.ts`. Use the unique constraint to handle simultaneous requests. Propagate unrelated write failures.

```ts
import { defineModel, defineService, UniqueConflictError } from "def9/server"
import type { z } from "zod"
import type { contract } from "../contract.ts"
import waitlist from "../index.ts"

const entries = defineModel(waitlist, { unique: ["email"] })
type ListInput = z.output<typeof contract.operations.list.input>

export const waitlistService = defineService(waitlist, {
  setup: ({ model }) => {
    const rows = model(entries)
    return {
      async join(email: string) {
        try {
          await rows.create({ email })
        } catch (error) {
          if (!(error instanceof UniqueConflictError) || !error.columns.includes("email")) throw error
        }
        return { success: true } as const
      },
      list({ pagination }: ListInput) {
        return rows.findMany({
          select: ["id", "email", "createdAt", "updatedAt"],
          orderBy: [["createdAt", "desc"]],
          pagination,
        })
      },
    }
  },
})
```

Create `src/modules/waitlist/server/handlers.ts`. The contract supplies the handler types.

```ts
import { defineHandlers } from "def9/server"
import waitlist from "../index.ts"
import { waitlistService } from "./services.ts"

export default defineHandlers(waitlist, {
  join: ({ input, use }) => use(waitlistService).join(input.email),
  list: ({ input, use }) => use(waitlistService).list(input),
})
```

## Install and verify

In `src/def9.config.ts`, import `waitlist` from `"./modules/waitlist/index.ts"` and append `waitlist()` to the modules array. Keep `auth()` installed. From the app root run

```sh
npx def9 check
npx def9 describe
npx def9 build
npx def9 migrate
npx def9 migrate status
npm start
```

Look for `waitlist` in the JSON report. In another terminal send a request twice.

```sh
curl -i http://127.0.0.1:39490/api/v1/waitlists/join -H 'content-type: application/json' -d '{"email":"reader@example.test"}'
curl -i http://127.0.0.1:39490/api/v1/waitlists
```

Both submissions should succeed. An anonymous list request should return 401. Try an invalid email and check that the validation message explains the problem. Sign in as the first admin to verify one stored row.

For a browser app with `@def9/client`, use the contract in a same-origin client.

```ts
import { createClient } from "@def9/client"
import { contract as waitlist } from "./modules/waitlist/contract.ts"

const api = createClient({ modules: { waitlist } })
await api.waitlist.join({ email: "reader@example.test" })
```

For a custom page, follow [the admin guide](admin.md). Restrict address visibility to authorized operators. Keep the API permission check even when the UI hides the page.
