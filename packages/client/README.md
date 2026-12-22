# @def9/client

A typed client for [Def9](https://def9.dev) apps. It takes the same contracts your server uses, so inputs, results and errors have the right types. It works with any UI framework, or none.

```sh
npm install @def9/client
```

## Use it

```ts
import { contract as auth } from "@def9/auth/contract"
import { createClient } from "@def9/client"

import { contract as waitlist } from "../modules/waitlist/contract.ts"

export const api = createClient({ modules: { auth, waitlist } })

await api.waitlist.join({ email: "ada@example.com" })
```

## With TanStack Query

`@def9/client/query` makes options for the hooks you already use in React, Vue, Svelte, Solid or Angular.

```ts
import { createQueryOptions } from "@def9/client/query"

import { api } from "./api.ts"

export const q = createQueryOptions(api)
// useQuery(q.waitlist.list.queryOptions({}))
```

## Read more

- [Client guide](https://def9.dev/docs/client)
- [TanStack Query](https://def9.dev/docs/client/tanstack-query)
- [Handle errors](https://def9.dev/docs/client/error-handling)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
