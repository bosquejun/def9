# When Def9 starts, reloads and stops in a Next.js app

Type: grilling
Status: open
Blocked by: 01, 04, 06, 23

## Question

Next.js starts the process, so when does Def9 start, and what does starting include? The answer has to hold on Vercel, where a copy of the app starts with a request and can stop at any time.

- **When:** in `instrumentation.ts`, or when something first needs it? `next build` [never calls `register()`](01-server-code.md#answer), and neither do some of the processes behind `next dev`. Payload starts [on the first call](04-other-backends.md#answer), and tries again after a failed start. What does a visitor see while it starts, and when it can't?
- **Once:** Next.js loads the config several times in one process, and an object on `globalThis` [reaches every copy](01-server-code.md#answer). Does Def9 keep itself there, in production too? One copy on Vercel serves several requests at once, so nothing from a single request may stay on it.
- **What it does:** today [starting](../../../packages/def9/src/server/app.ts) opens the database, handles migrations, looks for tables that something else changed, loads handlers, starts the job worker and reports usage. Which of these belong here? Looking for changed tables replays every migration over a second, direct connection. In production Def9 [doesn't start while a migration is pending](../../../packages/def9/src/app/config.ts), so what happens to pages that are already cached?
- **In development:** what happens to the running app after an edit to a module, its contract or a migration? On `globalThis` it runs old code until the server restarts, and nothing stops the timers and connections of an old copy. Payload listens to Next.js's own reload messages, which broke several times. Is there a public way?
- **Stopping:** who calls `close()` on one long-running server, so that running jobs can finish? Next.js exits without waiting for the app's own `SIGTERM` handler, unless the app takes over with `NEXT_MANUAL_SIG_HANDLE`. What gets lost on Vercel, where a copy gets half a second before it's deleted, and no sign before it's paused?
- **The first admin:** every start without one [replaces the setup token](../../../docs/def9/auth.md#safety), so several copies would keep replacing each other's. `DEF9_AUTH_SETUP_TOKEN` avoids that. Does an app on Next.js have to set it?
- **`proxy.ts`:** does it get the running app too, or do without? Next.js says [not to rely on shared modules or globals](https://nextjs.org/docs/app/api-reference/file-conventions/proxy) there. Importing the app's code there also brought old code back in `next dev`.
- **The Edge copy of `instrumentation.ts`:** Next.js builds one in every app, and [importing Def9 at the top of the file stops the build](22-edge-runtime.md#answer), unless a check of the runtime is around the import. Does the app's author write that check, or does a wrapper make the file unnecessary? A comment in Def9's packages would also let apps without Edge code forget the check. Is it worth adding?
- **In an app that uses Edge,** `register()` runs there as well. What does Def9 start then, if [What Def9 does on the Edge runtime](23-edge-support.md) lets it run there?
