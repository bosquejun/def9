# What running on Vercel takes

Type: research
Status: resolved

## Question

What does a Next.js app get on Vercel today, and which parts of Def9 don't fit? No server stays on there between requests.

- **Runtime:** which runtime does Next.js use there by default? Is anything left that needs the Edge runtime, which [Next.js has deprecated](https://nextjs.org/docs/messages/edge-runtime-deprecated)? What could Def9 do in `proxy.ts`?
- **The life of a copy:** when does one start and stop, what is suspended in between, and can it hear that it stops? How long may a request take on each plan, and what does a slow start cost?
- **Work after the response:** `after()`, Schedules, Queues, Workflow and Daemons. For each, which plans have it, how often and how punctually it runs, for how long, what happens after a failure, and whether it's still in beta. Which could call [`app.jobs.run()`](../../../docs/def9/jobs.md#running-jobs-yourself)?
- **Postgres:** how many connections do many copies open, what does `attachDatabasePool` do, and does Def9's adapter work through a connection pooler? [One of its errors](../../../packages/databases/postgres/src/dialect.ts) asks for a direct connection.
- **Migrations:** where do people run them in a deploy, for production and for preview deployments? What happens when a deploy is rolled back?
- **Shared state:** what do people use for rate limits and caches, and what do the free plans allow?
- **Next.js's cache there:** where do cached pages and functions live, how fast does a cleared tag reach every region, and what is billed?
- **Requests:** which header holds the visitor's address and can be trusted? How big may a request be? What do the changing addresses of preview deployments mean for cookies, and for Google and GitHub, which need a registered return address?

Take the facts from Vercel's own docs, with the plan and the date for each limit.

## Answer

Nothing here needs the Edge runtime, and background jobs can stay, though they run differently. Def9's core has to change for that, because today a scheduled job wouldn't run on a copy of the app that has just started.

- **Edge runtime:** Vercel and Next.js both use Node.js by default, and Next.js has deprecated Edge. Def9 couldn't run there as it is: it connects to Postgres through `pg`, hashes passwords with Node.js's `scrypt`, and reads migration files.
- **The life of a copy:** Vercel starts a copy when no other has room, and one copy serves several requests at once. After its last request it's paused, so its timers stop. Nothing announces the pause. Before it's deleted, it gets half a second.
- **Background jobs:** the worker can't be relied on. `after()` can run a queued job right after the response. A schedule can pick up the rest: at most every 15 minutes on Hobby, and every minute on Pro. A run can start up to 15 minutes late on Hobby. Schedules are in beta.
- **Limits:** a request may take 300 seconds on Hobby and 800 on Pro, including the work after the response. It may be 4.5 MB.
- **Postgres:** requests should work through a connection pooler. Migrations need a direct address, and so does the check for changed tables at startup.
- **Kept in memory:** each copy counts rate limits on its own, so five attempts at a password become five per copy. The default cache is also per copy. SQLite doesn't work at all.
- **Next.js's own cache** works as it is. A cleared tag reaches every region within 300 ms.

What this means for Def9, still to be decided:

- **Scheduled jobs** count from the moment a copy starts, so a schedule that wakes a new copy finds none due. Billing's hourly catch-up would often be skipped.
- **`app.jobs.run()` has no time limit.** It goes on until nothing is due, so Vercel may cut it off in the middle of a job.
- **Rate limits** need counters that all copies share.
- **Postgres** takes two addresses, a small pool, and idle connections that close before a pause. Def9 has a setting for one address.
- **Migrations** have to run before the build if the build reads the database. If it doesn't, before the release is enough.

This comes from reading docs and code. Nothing was deployed or measured. How long Def9 takes to start there is still unknown, and so is how it behaves behind a real pooler.

Full findings and sources, with a table of Def9's features on Vercel: [What running on Vercel takes](https://github.com/bosquejun/def9/blob/research/nextjs-vercel/.scratch/nextjs/research/06-vercel.md).
