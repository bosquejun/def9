# How the admin is built and served in a Next.js app

Type: prototype
Status: resolved
Blocked by: 05, 07

## Question

How does [today's admin](../../../docs/def9/admin.md#how-its-built) get built, and served at its path, in a Next.js app on Vercel and on one server, without changing any module's screens?

Put the sample app's admin into a throwaway Next.js app, in the way that [How Next.js can serve a ready-built admin](05-serving-the-admin.md#answer) favors: files in `public/admin`, with rewrites and headers from a wrapper in `next.config.ts`. That worked with a small stand-in, without a browser. See whether it holds with the real one:

- **Building:** does the wrapper build the admin inside `next build`, or does a command before it? Does it find every module's screens, in this repository and from npm?
- **Keeping screens out of the app's build:** Next.js compiles what a module's `admin` loader points to, and a screen with `useState` [stops the build](01-server-code.md#answer). One Turbopack rule for each screen file, set in `next.config.ts`, kept them out in the test. Does it do that for the official modules and for the app's own?
- **Developing:** an edit to a module's screen shows up in the browser during `next dev`, with Vite's server behind a rewrite.
- **Opening it:** a link straight to a record works, reloading works, and the page keeps its strict content security policy. A missing file stays a 404, also in an app with a page for every address.
- **Staying apart:** the app's layout and styles don't reach the admin, and the admin's headers don't reach the app's pages.
- **The app's `proxy.ts`** does run in front of the admin. It can replace its headers or send `/admin` somewhere else, and only the app can leave the admin out. Does `init` look for one, does `next dev` warn, or do only the docs say so?
- **Signing in and out** works, also for someone who signed in on an app page.
- **Moving it or leaving it out:** another path, or no admin at all. What if the app already has a page at `/admin`?

## Prototype

A throwaway app with Next.js 16.5.3, SQLite and the npm packages of Def9 0.5.0: auth, organizations, the admin, and a module of the app's own with a screen. The core was patched to compare modules by ID. A stand-in for `withDef9()` built the admin inside `next build` and copied it to `public/admin`.

- **Building** took under a second, and the files are 1.8 MB. The wrapper found the screens of all three modules, from npm and from the app.
- **Screens in the app's build:** with one Turbopack rule for each, the build passed. Without them it stopped on `useState`.
- **Opening it:** `/admin`, a link straight to a screen and a reload worked in a browser. The strict policy was on the admin only. The app's layout and styles stayed out, also in an app with a page for every address.
- **Signing in** through the admin's form worked, and the app page saw the same session. So did signing out through the API. A sign-in from another site was refused.
- **In `next dev`,** an edit to the module's screen appeared in the open page, and a counter on it kept its value. That needed a change in `@def9/admin`: Vite's live connection gets a path of its own. Without it the page never updated.
- **Two traps:** a missing file under `/admin/assets` was a 404, but still with the header that keeps it for a year. Next.js also compiles a wrapper that ends in `.mjs`, which broke loading the config, while `.js` worked.

Not tried: Vercel, an app's own `proxy.ts` with the real admin, another path than `/admin`, webpack, and modules from a workspace.

## Answer

`withDef9()` builds today's admin into the app's `public/admin`, and no module changes. Decided with the developer on 28 December 2026, after [the prototype](#prototype).

- **Building** happens inside `next build` and `next dev`, without another command. Git ignores the built files.
- **Where:** at `/admin`, or the path in `admin({ path })`. Without the admin module, nothing is built. When the app has a page or a `public` folder at that path, the build stops and says so.
- **Screens** stay out of the app's build through one Turbopack rule for each, which the wrapper writes.
- **The app's own `proxy.ts`** runs before the admin, and only the app can leave it out. The docs show the line, and `next dev` warns when it's missing. Def9 never edits the file.
- **A missing file** gets an answer that browsers never keep.
- **In `next dev`,** the admin comes from Vite's server through a rewrite. For that, `@def9/admin` gives Vite's live connection a path of its own.
