# @def9/admin-kit

Adds screens for your own module to the [Def9](https://github.com/bosquejun/def9) admin, [`@def9/admin`](https://www.npmjs.com/package/@def9/admin). It can make the pages from your contract, or you can write them in React.

```sh
npm install @def9/admin-kit @def9/ui @hugeicons/core-free-icons @hugeicons/react @tanstack/react-query react
```

## Use it

This gives a module with a `resource()` called `items` pages to list, create, edit and remove them:

```ts
// src/modules/tasks/admin/index.ts
import { defineAdmin } from "@def9/admin-kit"
import { CheckListIcon } from "@hugeicons/core-free-icons"

import { contract } from "../contract.ts"

const tasksAdmin = defineAdmin(contract, {
  resources: [{ name: "items", label: "Tasks", to: "/", icon: CheckListIcon }],
})
export default tasksAdmin
```

Then add `admin: () => import("./admin/index.ts")` to the module's `defineModule()`.

## Read more

- [Add your own screens](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28modules%29/admin/screens.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
