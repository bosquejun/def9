# How Next.js can serve a ready-built admin

Researched 28 December 2026 from official docs, source code and the W3C's CSP draft, and by running small apps. Source links are pinned to the release or commit I read. Vercel's docs have no versions. My own conclusions are marked **Inference**.

I used Next.js 16.5.3 with Turbopack and Cache Components, Vite 8.4.6, and Node.js 26 on macOS. A two-page Vite app stood in for the admin. For sizes I built the real admin of Def9 0.4.0 from npm, with auth, organizations and billing. **Ran** means I saw it happen, with curl and scripts, never in a browser. **Read** means I only have the docs or the source. I deployed nothing. For Vercel, I built with its [open-source adapter](https://github.com/nextjs/adapter-vercel/tree/eb0f97b018b73ead8cad9c7fcccc3db2585aaad6) and read what it would upload.

## Answer

- **The evidence favors files in `public/admin`**, with two rewrites and a few headers that a wrapper adds in `next.config.ts`. Links to a screen, reloads, the strict policy, long caching, and the admin's own React and styles all held (ran).
- **Vercel then serves the admin without starting the app**, unless the app's `proxy.ts` covers it. The files are static, and no function is made for `/admin` (ran the adapter).
- **That `proxy.ts` runs in front of the admin**, and only the app can keep it away. A nonce policy like the one in Next.js's guide would block the admin's scripts.
- **A page that Next.js bundles can't keep `script-src 'self'`.** It always has inline scripts.
- **A Route Handler works, but gives less.** The app's own headers replace its policy, and every screen and file starts a function.
- **In `next dev`, a rewrite to Vite's server works**, hot reload included, once Vite's socket has a path of its own.
- **Today's build can run inside `next build`.** The loader hooks find every module's screens from `next.config.ts`, and bundling the real admin took about a second.
- **`next.config.ts` can also keep those screens out of the app's own build**, with one Turbopack rule for each file.

## Comparison

All of it ran, except where it says read.

|                               | Files in `public/`               | Route Handler that reads the files                             | Rewrite to another server                          | Page that Next.js bundles                               |
| ----------------------------- | -------------------------------- | -------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------- |
| Links to a screen, reloads    | Work, with a rewrite             | Work                                                           | Work                                               | Work, with a catch-all route                            |
| `script-src 'self'`           | Holds on `/admin` alone          | Holds, unless the app sets a policy for every path             | Holds. The other server's headers arrive untouched | Can't hold                                              |
| The app's layout and styles   | Stay out                         | Stay out                                                       | Stay out                                           | Get in, unless the app moves its pages to a route group |
| React                         | The admin's own copy             | Its own                                                        | Its own                                            | Next.js's canary, not the installed one                 |
| The app's `proxy.ts`          | Runs first                       | Runs first                                                     | Runs first, but can't change the headers           | Runs first                                              |
| Caching of files with a hash  | `immutable`, through `headers()` | `immutable`, set by the handler                                | As the other server says                           | Next.js does it (read)                                  |
| On Vercel                     | Static files                     | A function each time. Prerendered, still one for each new link | Needs a server that stays on                       | Static page, or a function each time with a nonce       |
| Hot reload in `next dev`      | Through the third column         | Through the third column                                       | Works                                              | Next.js's own (not tried)                               |
| Finding modules' screens      | Loader hooks in `next.config.ts` | The same                                                       | The same                                           | A generated file of imports (read, Payload)             |
| Tailwind                      | As today, in the Vite build      | The same                                                       | The same                                           | The app's PostCSS has to run Tailwind                   |
| One copy of React and the kit | As today, in the Vite build      | The same                                                       | The same                                           | Up to Turbopack (not checked)                           |

## Files in `public/`

**Ran** in `next start` and `next dev`, with the admin's files in `public/admin`:

- **Two rewrites are needed.** Next.js serves [exact file names only](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/router-utils/filesystem.ts#L886-L904). `/admin` goes to `/admin/index.html`, and so does `/admin/:path((?!assets/).*)`. The files themselves come first, because these rewrites are [tried after the files and before dynamic routes](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/rewrites.mdx?plain=1#L87-L98). They also won over an app's own `[...slug]` page.
- **Headers come from `headers()`.** They apply [to files in `public/` too](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/headers.mdx?plain=1#L43), and [the last match wins](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/headers.mdx?plain=1#L47). A wrapper that adds its entries after the app's kept the strict policy on `/admin`, while other pages kept the app's looser one.
- **Caching.** The default is [`max-age=0`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/03-file-conventions/public-folder.mdx?plain=1#L30). `headers()` changed that to `immutable` for `assets/` and `no-cache` for the page, which then answered 304 to its ETag.
- **An app on the Edge runtime**, without Cache Components and with the older `middleware.ts`, gave the same results.
- **The real admin** was served the same way, with Def9's exact policy. It's 85 files and 2.0 MB, the largest 1.0 MB. Its page has no inline script or style.
- **A trap.** A missing file in `assets/` is a 404. But if the app has a `[...slug]` page at its root, that page answers with 200, and the folder's `immutable` header goes on it. A tab left open during a deployment could then keep HTML under a script's name for a year (**Inference**). Listing the exact files in `headers()` would avoid it (not tried).
- **The app can take the path.** A page at `app/admin/page.tsx` comes before the rewrite (read).
- **Nothing is shared.** The admin is a document of its own, so its styles and React don't reach the app either (**Inference**).
- **Links from the app** need a plain `<a>`, as for [another zone](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/multi-zones.mdx?plain=1#L116). `<Link>` asks for data that isn't there.

`output: "standalone"` [doesn't copy `public`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx?plain=1#L51), so a Dockerfile has to, as for any Next.js app (read).

## The app's proxy

- Without a `matcher`, `proxy.ts` runs on [every request, files in `public/` included](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx?plain=1#L77) (ran).
- **Its headers win.** They are [written over those from `headers()`](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/router-utils/resolve-routes.ts#L743-L767) (ran).
- **The guide's nonce policy blocks the admin.** It uses [`'strict-dynamic'`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/content-security-policy.mdx?plain=1#L97), and its [matcher](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/content-security-policy.mdx?plain=1#L139-L146) covers `/admin`. The policy arrived on the admin's page (ran). With `'strict-dynamic'`, browsers [ignore `'self'`](https://www.w3.org/TR/2026/WD-CSP3-20261208/#strict-dynamic-usage), and the admin's script tag has no nonce (read).
- **A proxy that adds a language** sent `/admin` and its files to `/en/admin` (ran).
- **Only the app can exclude the admin.** With `admin` left out in the matcher, the proxy didn't run there (ran). A package can't do it, because a matcher [has to be a constant in that file](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/03-file-conventions/proxy.mdx?plain=1#L138).
- **A policy in the page itself** would survive a proxy that sets a looser one, since [all policies apply](https://www.w3.org/TR/2026/WD-CSP3-20261208/#multiple-policies). It can't undo a stricter one, and [`frame-ancestors` doesn't work there](https://www.w3.org/TR/2026/WD-CSP3-20261208/#meta-element) (read).

## A Route Handler that reads the files

**Ran**, with one `[[...path]]/route.ts`:

- **The app's headers replace the handler's.** A policy from `headers()` or the proxy won. Next.js [adds a handler's header only if it isn't set yet](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/send-response.ts#L72-L82).
- **It runs for everything**, assets included. Under `output: "standalone"` and on Vercel the files must be traced into the function. That worked for a folder named in the code. The server-code research, on the branch `research/nextjs-server-code`, saw a built admin left out.
- **Prerendering helps only in part.** With `generateStaticParams` and `"use cache"`, each built file became a cached response with its own headers. A link to one record isn't a file, so each new one ran the function once and then took a cache entry.

## Another server behind a rewrite

**Ran** in `next start` and `next dev`:

- Pages, reloads and assets arrive with the other server's headers. Next.js [adds none of its own](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/router-utils/resolve-routes.ts#L960-L966), neither from `headers()` nor from the proxy.
- In production this needs a server that stays on, which the map rules out. In development it fits Vite's server.

**Hot reload.** By default Vite opens its socket at `/admin/`. Next.js never answers it, because it drops closing slashes with a redirect and [leaves such a socket open](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/router-server.ts#L1177-L1200). With `server.hmr.path` set, the socket opened through Next.js's port, and an edit to a module's screen arrived there. Def9's Fastify adapter [redirects to Vite's own address](../../../packages/frameworks/fastify/src/admin.ts) instead. `redirects()` could do the same (not tried).

**One command.** The wrapper started Vite's server from `next.config.ts` when `next dev` began. A change to `next.config.ts` restarted both. Next.js loads the config twice in one process, so the wrapper has to start Vite once.

## A page that Next.js bundles

**Ran**, with the same screens imported by a Client Component in a catch-all route:

- **Inline scripts.** The page had four, also with `experimental.sri`, which only covers files. So the policy needs `'unsafe-inline'`, a nonce, or a hash for each script (not tried). A nonce [needs a page rendered for each request](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/content-security-policy.mdx?plain=1#L391-L397). With one, all scripts carried the nonce, and the page was no longer cached.
- **Layout.** The app's header and styles were in the page. A root layout of its own fixed that, but the app then has to [have no layout at the top](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/03-file-conventions/layout.mdx?plain=1#L143-L146) and move its pages into a route group. Inside one shared layout, [global styles stay loaded](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/01-getting-started/11-css.mdx?plain=1#L364) as people move between pages, so the admin's would reach the app too (read).
- **React.** The browser got 19.3.0-canary, which is [built into Next.js](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/01-getting-started/01-installation.mdx?plain=1#L133), while 19.3.1 was installed.
- **Tailwind.** The build failed on Tailwind's `source()` until the app had Tailwind's PostCSS plugin. That config is [shared with the app](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/turbopackLocalPostcssConfig.mdx) by default (read).

## Building it

**Ran**, with a stand-in for `withDef9()` in an installed package. It imports `def9.config.ts`, finds each screen, writes the entry and the Tailwind sources, and runs Vite.

- **Finding screens.** [Def9's loader hooks](../../../packages/def9/src/server/admin/entries.ts) work from `next.config.ts`. They gave the source files, an app's own `.tsx` screen and an installed module's. In bundled server code they give compiled files instead, as the server-code research saw.
- **Where to build.** Both the config function and [`runAfterProductionCompile`](https://github.com/vercel/next.js/blob/v16.5.3/docs/03-architecture/nextjs-compiler.mdx?plain=1#L288) worked. The files were in `public/` in time for the adapter, and for `next start`, which [lists the folder once](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/router-utils/filesystem.ts#L318-L327) when it starts. The config is loaded twice in `next build` too.
- **Time.** Bundling the real admin took 0.7 to 1.3 seconds.
- **Keeping the screens out of the app's build.** Turbopack follows each `admin` loader, and a screen with `useState` stops the build. A rule with a loader that returns `export default undefined` prevented it, in `next build` and `next dev`, without touching the module:

  ```ts
  turbopack: { rules: { "./modules/notes/admin/index.tsx": { loaders: ["with-admin/empty"], as: "*.js" } } }
  ```

  `with-admin` is my stand-in's name. The path starts from the app's folder. It needs the `./`, or `../../` for a workspace package. Without it, the rule did nothing and said nothing. The wrapper already knows these files from the loader hooks.

## Vercel

- **What gets uploaded.** With the adapter, `public/admin` became static files and got no function. The order was headers, proxy, files, then rewrites, as in `next start` (ran). Vercel's builder uses that adapter [when a variable is set](https://github.com/vercel/vercel/blob/1171826449869b98c484b5932583f70cace3f924/packages/next/src/index.ts#L180-L187). Its older path [uploads `public/` too](https://github.com/vercel/vercel/blob/1171826449869b98c484b5932583f70cace3f924/packages/next/src/index.ts#L2643-L2650) (read).
- **Caching.** Static files are [cached for the life of the deployment](https://vercel.com/docs/caching/cdn-cache#static-files-caching). A proxy [runs before that cache](https://vercel.com/docs/routing-middleware) (read).
- **Limits** (read): by default, [250 MB for a function and 4.5 MB for its response](https://vercel.com/docs/functions/limitations). A build may take [45 minutes, and there's no cap on built files](https://vercel.com/docs/limits).
- **What functions would carry.** The tracer inside Next.js followed the compiled Def9 config to 3,723 files and 48 MB. Traced alone, `@def9/admin` came to 37 MB: its screens, icons, Vite and Tailwind (ran). [`outputFileTracingExcludes`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx?plain=1#L118) could drop it (not tried).
- **Open tabs after a deployment.** Skew protection covers [requests that Next.js itself makes](https://vercel.com/docs/skew-protection#how-it-works), not the admin's (read).

## How others embed an admin

All read:

| Project           | Way                                                                                                                                                                                                                                                                                                                                                       | The app's layout                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Sanity (13.6.1)   | A page. [`NextStudio`](https://github.com/sanity-io/next-sanity/blob/cf5749fb1c51da0f0b85b7569cacd5d985420b04/packages/next-sanity/src/studio/client-component/NextStudio.tsx#L41-L79) in a [catch-all route](https://www.sanity.io/docs/nextjs/embedding-sanity-studio-in-nextjs)                                                                        | The guide moves it into a route group when it draws things that don't belong in the studio                                            |
| Payload (3.97.0)  | Pages, with a [generated import map](https://github.com/payloadcms/payload/blob/v3.97.0/docs/custom-components/overview.mdx#L143-L149) for custom screens                                                                                                                                                                                                 | Replaced by [its own `<html>`](https://github.com/payloadcms/payload/blob/v3.97.0/packages/next/src/layouts/Root/index.tsx#L125-L136) |
| Keystatic (5.0.5) | A Client Component, [drawn by a nested layout](https://github.com/Thinkmill/keystatic/blob/2c907948dda41dbe3a60a90a77848fd73b0c8985/docs/src/content/pages/installation-next-js.mdoc#L70-L80)                                                                                                                                                             | Stays around it (**Inference**)                                                                                                       |
| Tina (CLI 4.0.7)  | Ready-built by Vite [into `public/admin`](https://github.com/tinacms/tinacms/blob/d242c7346292f90f89521a81e723608b656e3c9e/packages/%40tinacms/cli/src/next/config-manager.ts#L252-L261), with [one rewrite](https://github.com/tinacms/tinacms/blob/d242c7346292f90f89521a81e723608b656e3c9e/examples/next/tina-self-hosted-demo/next.config.js#L30-L33) | Stays out                                                                                                                             |

Tina is the closest precedent. It builds with [`tinacms build && next build`](https://github.com/tinacms/tinacms/blob/d242c7346292f90f89521a81e723608b656e3c9e/examples/next/tina-self-hosted-demo/package.json#L7-L9), and `tinacms dev -c "next dev"` runs Vite beside Next.js. Its screens live [after a `#`](https://github.com/tinacms/tinacms/blob/d242c7346292f90f89521a81e723608b656e3c9e/packages/tinacms/src/admin/index.tsx#L13), so it doesn't need the second rewrite.

## What it means for Def9

These are options with their evidence. The developer decides. All of it is **Inference**.

1. **Which way.** The evidence favors `public/` in production and a rewrite to Vite in `next dev`. The admin and its modules stay as they are. The price is a wrapper in `next.config.ts` and generated files in the app's `public` folder, which Git should ignore.
2. **Who builds.** A wrapper can do it inside `next build`, so Vercel's usual command works. Tina's way, a command before `next build`, is plainer to follow, but the app's `build` script has to change.
3. **The proxy.** Def9 can't promise that an app's `proxy.ts` stays out. `init` could look for one and say what to add to its matcher. `next dev` could check the admin's own headers and warn.
4. **What has to change in Def9.** The output folder, Vite's socket path in development, and the code that [maps compiled files back to source](../../../packages/def9/src/server/admin/entries.ts), since a Next.js app has no `dist/`.
5. **Functions.** Someone has to decide whether to keep the admin's builder and screens out of every function.

## Not checked

- Any browser. I compared headers and pages with the rules, but didn't see a policy enforced or a screen drawn.
- Anything on Vercel itself, including which header wins there when a Route Handler and `headers()` both set one.
- The real admin with sign-in, its API and hot reload in Next.js.
- Apps with `basePath`, `trailingSlash`, several languages, or an admin at another path.
- A new module in `def9.config.ts` while `next dev` runs, or path aliases in that file.
- webpack, Bun, pnpm, Windows and Linux.
