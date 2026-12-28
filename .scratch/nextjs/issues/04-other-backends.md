# How other backends live inside Next.js

Type: research
Status: resolved

## Question

How do frameworks and libraries with a backend of their own run inside a Next.js app, and what did they change or regret? Payload comes closest to Def9, with a config, an API and an admin inside the app. Also cover Better Auth, Auth.js, tRPC, oRPC, Clerk and Convex.

For each, record:

- what someone adds to their app: files, a wrapper in `next.config.ts`, and which parts a CLI writes
- who starts it, how it keeps one instance, and what happens during `next build`, in `next dev` and on Vercel
- how an app page calls it as the visitor, and what "not found" and "not allowed" turn into
- how it works with Server Actions, forms and cookies
- what it does about caching under Cache Components, and what it leaves to the app's author
- how it runs background jobs and migrations on Vercel, where it has them
- how its packages are split, and which parts may use React
- what broke when Next.js changed, and what the maintainers changed or regretted. Did any of them move away from Next.js, or make it one of several, and why?

## Answer

Most of these projects keep the Next.js side thin: one module that holds the config, one catch-all route and a few helpers. Payload comes closest to Def9, and much of its trouble came from an admin made of Next.js pages.

- **Starting:** Payload starts on the first call, keeps one instance on `global`, and clears it when a start fails, so the next call tries again. No project relies on `instrumentation.ts` alone.
- **Reading as the visitor:** the page passes on `headers()`, or a helper reads them. Three projects made this safer after release. Payload 4 checks access by default for calls inside the app. Clerk moved its checks out of the proxy and into pages. Auth.js fixed a check that let everyone in when its config was broken.
- **"Not found" and "not allowed":** most leave both to the app's author. Next.js's own `forbidden()` and `unauthorized()` are still experimental.
- **Caching:** left to the app's author everywhere. The two cached reads I found ignore who is asking, so they're only safe for public data.
- **Jobs and migrations on Vercel:** a schedule calls Payload's job route, which checks a secret. Its migrations run before the build.
- **When Next.js changed,** code built on its internals broke most often, such as Payload's reload in development.
- **Moving away:** none left Next.js. Payload 4 makes it one of two, so that people can pick another framework.

What this means for Def9, still to be decided:

- **Starting** on first use, and trying again after a failed start.
- **One place** that turns "not found" and "not allowed" into pages. There's nothing to copy.
- **Public data** through a call that never sees the visitor, and whether only that may be cached.
- **After an edit in development,** how Def9 learns that its config changed.
- **Before `next build`,** whether the app imports any file that Def9 generates. Payload needed a build command of its own for that.

This comes from reading docs and code. Nothing was run. I didn't check how the smaller projects behave with Cache Components on.

Full findings and sources, with a comparison table: [How other backends live inside Next.js](https://github.com/bosquejun/def9/blob/research/nextjs-other-backends/.scratch/nextjs/research/04-other-backends.md).
