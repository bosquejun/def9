# @def9/plan-limits

Holds the member limit of a billing plan in [Def9](https://def9.dev) apps. It refuses new invites to an organization once its members and open invites fill its plan.

It needs [`@def9/organizations`](https://www.npmjs.com/package/@def9/organizations) and [`@def9/billing`](https://www.npmjs.com/package/@def9/billing) in the same app.

```sh
npx def9 add plan-limits
```

## Use it

Give every plan a `members` limit. `null` means no limit.

```ts
// src/def9.config.ts
import auth from "@def9/auth"
import billing from "@def9/billing"
import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"
import organizations from "@def9/organizations"
import planLimits from "@def9/plan-limits"
import { sqlite } from "@def9/sqlite"

export default defineConfig({
  framework: fastify(),
  database: sqlite(),
  modules: [
    auth(),
    organizations(),
    billing({
      plans: [{ id: "free", name: "Free", limits: { members: 3 } }],
    }),
    planLimits(),
  ],
})
```

Two invites at the same moment can both pass, and moving to a smaller plan doesn't cancel open invites.

## Read more

- [Plan limits guide](https://def9.dev/docs/plan-limits)
- [Write your own extension](https://def9.dev/docs/extensions)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
