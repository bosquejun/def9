# @def9/ui

The React components and styles behind the [Def9](https://github.com/bosquejun/def9) admin. Use them in the screens you write with [`@def9/admin-kit`](https://www.npmjs.com/package/@def9/admin-kit), so they match the rest.

```sh
npm install @def9/ui
```

## Use it

Import each component from its own path:

```tsx
import { Button } from "@def9/ui/components/button"

export function SaveButton() {
  return <Button type="submit">Save</Button>
}
```

The admin already loads the styles. They need Tailwind CSS 4 anywhere else, and come from `@def9/ui/globals.css`.

## Read more

- [Add your own screens](https://github.com/bosquejun/def9/blob/main/apps/docs/content/docs/%28modules%29/admin/screens.mdx)

Def9 is a developer preview, so expect changes between versions. All its packages share one version, and `npx def9 upgrade` moves them together.

MIT licensed.
