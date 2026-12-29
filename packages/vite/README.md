# @def9/vite

Serves a [Vite](https://vite.dev) app from a [Def9](https://def9.dev) module, at `/` or any other path.

```sh
npm install @def9/vite vite
```

## Use it

Put the Vite app in the module's `web` folder, and describe it next to the module:

```ts
// src/modules/storefront/site.ts
import { viteSite } from "@def9/vite"

const site = viteSite({ path: "/" })

export default site
```

Then point the module at that file, with `site: () => import("./site.ts")` in `defineModule()`. `def9 build` bundles the app, and `def9 develop` serves it with hot reload.

## Read more

- [Add a frontend](https://def9.dev/docs/frontend)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
