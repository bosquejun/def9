# How Next.js can serve a ready-built admin

Type: research
Status: resolved

## Question

What are the ways to serve [Def9's admin](../../../docs/def9/admin.md#how-its-built) at `/admin` inside a Next.js app? It's a React app with its own router and styles, which Vite builds into static files from the screens of the installed modules.

Compare at least these: files in `public/`, a Route Handler that reads the built files, a rewrite, and a page that Next.js bundles itself, as Sanity Studio and Payload do. For each, cover:

- links straight to a screen, and reloading there
- the admin's [strict content security policy](../../../docs/def9/security.md#response-headers), next to the scripts that Next.js puts in its own pages
- whether the app's layout, styles or version of React reach the admin, or the other way round
- caching of files with a hash in their name, and what Vercel serves without starting the app
- hot reload of a module's screens during `next dev`, where `def9 develop` runs Vite's server today
- how the installed modules' screens are found. Def9 [catches their `admin` loaders with Node's loader hooks](../../../packages/def9/src/server/admin/entries.ts), which need plain Node.js and not a bundle
- Tailwind, which has to see the source of every installed module
- single copies of React, the kit and each contract, which the admin depends on
- build time, and Vercel's size limits

## Answer

The evidence favors putting the built admin in the app's `public/admin` folder. A wrapper in `next.config.ts` adds two rewrites and the headers. The admin and its modules stay as they are.

- **Opening it:** links to a screen and reloads work, and `script-src 'self'` can be set for `/admin` alone. The app's layout, styles and React stay out.
- **On Vercel** the files are static, and no function is made for the admin.
- **The app's `proxy.ts`** still runs in front of it, and its headers win. Only the app's own matcher can leave the admin out. The policy in Next.js's guide, with a nonce, would block the admin's scripts.
- **The other ways:** a page that Next.js bundles always has inline scripts, and uses Next.js's own React. A Route Handler runs a function for each file, and the app's headers replace its policy. A rewrite to another server only suits `next dev`.
- **While developing,** `next dev` can pass `/admin` on to Vite's server, hot reload included, once Vite's socket has a path of its own.
- **Building:** today's loader hooks find the screens from `next.config.ts`, and Vite can run inside `next build`. The real admin took about a second: 85 files, 2 MB.
- **Screens in the app's build:** one Turbopack rule for each screen file keeps them out, without touching the module.
- **A trap:** in an app with a page for every address, a missing file under `/admin/assets` gets that page, and browsers keep it for a year.

What this means for Def9, still to be decided:

- **Who builds the admin:** the wrapper, or a command before `next build`, as Tina does.
- **What Def9 does about an app's `proxy.ts`.**
- **Whether functions leave out** the admin's builder and screens, about 37 MB.

Most of this was run, with Next.js 16.5.3 and a small stand-in for the admin. The addresses, the headers, the proxy, the trap and the screen rule were run again in a separate app. Not checked: any browser, Vercel itself, and the real admin with sign-in and its API.

Full findings and sources: [How Next.js can serve a ready-built admin](https://github.com/bosquejun/def9/blob/research/nextjs-serving-the-admin/.scratch/nextjs/research/05-serving-the-admin.md).
