# Sites

A site is a module's own browser app, such as a storefront at `/`. [Add a frontend](../../apps/docs/content/docs/%28guide%29/frontend.mdx) shows how to make one.

The admin is one app made of many modules' screens, so it owns its bundler, its React and its look. A site belongs to one module, which chooses all of that, so the two don't share a loader.

## Who does what

| Part                         | What it does                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| `site` in `defineModule()`   | Loads the site's definition, `() => import("./site.ts")`                                                  |
| `defineSite()` in the core   | The contract for a bundler package: `path`, `root`, `allow`, `build` and `develop`                        |
| `@def9/vite`                 | `viteSite()`, which implements it. Vite is only imported to build and develop.                            |
| `@def9/http`                 | `createPagePolicy()`, the content policy for the admin and for sites                                      |
| `@def9/fastify`              | Reads `dist/sites/<module>` at startup and serves it                                                      |
| `def9 build`, `def9 develop` | Call `buildSites()` and `developSites()` in the app's own process, so the config and Vite come from there |

`root` is relative to the file with the definition. `def9 build` finds that file as it finds admin screens, with a hook that intercepts the import. An app's own files are read from `src`.

## Which page answers

- **A site answers last.** Fastify asks for it in its not-found handler, so every route of the app wins, and so does the API's own 404.
- **`/api` and the admin's path belong to no site,** also when nothing is there. A client that gets a page instead of an error for a wrong address is hard to debug.
- **The longest path wins** between sites. Two at the same path stop the app and the build. So does one inside the admin's path.
- **An unknown page gets `index.html`,** because the browser's router decides. An unknown name that ends like a file, or is in `_assets`, is a 404.
- **`_assets` is cached for good.** Vite's usual `assets` could also hold files from `public/`, whose names have no hash.

## Security

A site gets the admin's strict content policy. `allow` adds origins by what they're for, and accepts nothing but plain `https` and `wss` origins, so a value can't add a rule. There is no way to allow inline scripts.

## While developing

One server answers for every site, at `http://localhost:39492` unless the port is taken. Sites share an address there as they do once built, so links and cookies between them work. It forwards what isn't a site's to the app, and the app redirects its visitors to it. It runs in its own process, so open pages survive a restart of the app.

## Not yet

- **Rendering on the server.** Use [`@def9/nextjs`](../specs/nextjs.md). Next.js owns every page there, so an app that runs inside it leaves the modules' sites out.
- **Large files.** The host keeps the built files in memory and doesn't answer range requests, so video belongs elsewhere.
