# How the admin is built and served in a Next.js app

Type: prototype
Status: open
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
