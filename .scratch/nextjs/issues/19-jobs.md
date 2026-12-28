# How background jobs run without a server that stays on

Type: grilling
Status: open
Blocked by: 06, 08

## Question

Today a [worker](../../../docs/def9/jobs.md#stores-and-workers) inside the app looks for due jobs every second. On Vercel its timer stops between requests, so what runs a job, and what can Def9 still promise?

- **Queued jobs:** can they run right after the response, in the same request? Next.js calls that [best effort](https://nextjs.org/docs/app/api-reference/functions/after), so what picks up the ones that didn't finish?
- **Scheduled and delayed jobs:** something has to wake the app. On Vercel's free plan [a schedule runs at most every 15 minutes, and up to 15 minutes late](https://vercel.com/docs/schedules/limits). Is late fine, or can a job say how late it may be?
- **A copy that has just started** finds no scheduled job due, because [the queue counts from its own start](../../../packages/def9/src/jobs/queue.ts). Should it count from the last run that the store remembers?
- **Long jobs** aren't promised on Vercel. They can't outlive the time limit of a request, 5 minutes on Vercel's free plan. `app.jobs.run()` has no limit of its own. Does it get one, so that it stops before Vercel cuts it off?
- **The worker:** does it turn itself off there? Left on, it can start a job just before the copy is paused.
- **Vercel's own services,** such as Queues: does Def9 use them, or stay with Postgres and one schedule? A Vercel daemon could run the worker, but that's a server that stays on.
- **Who depends on this:** billing handles Stripe's webhooks in a job and [catches up every hour](../../../packages/modules/billing/src/server/events/catch-up.ts). The catch-up may take 10 minutes, and saves its place only at the end. Listeners to events are jobs too.
- **Waking the app:** a public address with a secret, or [a private function](https://vercel.com/docs/schedules/handle-runs) that only Vercel's schedule can call? Vercel's example of a private one is a file of its own, outside Next.js, where a job couldn't clear cached pages the usual way.
- **When nobody set it up:** does the app refuse to start, warn, or let jobs wait without a word?
- **Jobs that change what a page shows:** a job in the worker [can't clear cached pages, and nothing reports it](03-changes-from-elsewhere.md#answer). It has to run inside a request, or send one to the app. [How soon a cached page shows a change](13-freshness.md) needs the same answer.
- **On one long-running server** the worker runs jobs as it does now, but has the same trouble with cached pages. Does anything else change there?
