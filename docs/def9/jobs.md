# Jobs

A **job** is background work a module defines: sending a digest, syncing with a payment provider, deleting expired tokens. A service queues it, or it runs on a schedule. Each instance of the app runs the jobs that are due, retries failures and keeps queued jobs in a store.

Listeners for [events](composition.md#events-and-listeners) run as jobs too, under the name `listener:<name>`, so everything below about stores, retries and leases applies to them.

## Define a job

Jobs are server code. Define them next to the module's services, and register each under a name in `defineHandlers()`:

```ts
// server/jobs.ts
import { defineJob } from "def9/server"
import { z } from "zod"

import feedback from "../index.ts"
import { digests } from "./services.ts"

export const sendDigest = defineJob(feedback, {
  input: z.object({ userId: z.string() }),
  attempts: 5,
  run: async ({ input, use }) => {
    await use(digests).send(input.userId)
  },
})

export const purgeVotes = defineJob(feedback, {
  schedule: "0 3 * * *", // 03:00 UTC every day
  run: async ({ use, signal }) => {
    await use(digests).purgeOldVotes({ signal })
  },
})

// server/handlers.ts
export default defineHandlers(feedback, handlers, {
  jobs: { sendDigest, purgeVotes },
})
```

The name, such as `sendDigest`, is stored with every queued run as `feedback.sendDigest`. Keep it stable: a run queued under a name the app no longer registers stays in the store and is never run.

| Option | Default | What it does |
| --- | --- | --- |
| `input` | `z.object({})` | Zod schema for what the job is queued with. Checked when it's queued and again when it runs. Values must survive JSON, so queue ISO strings, not dates. |
| `schedule` | none | A UTC cron schedule. The job runs with `{}` as its input, so `input` must accept it. |
| `attempts` | 3 | Tries before the job is marked failed. |
| `backoffMs` | 1000 | Wait before the first retry. Each later retry waits twice as long, up to an hour. |
| `timeoutMs` | 60000 | How long one try may run. Then its `signal` aborts and the try counts as failed. |
| `run` | required | Does the work. Throw to fail the try. |

`run` receives:

- `input`, parsed by the job's schema.
- `attempt`, which try this is, starting at 1.
- `signal`, which aborts when the try runs out of time or the app stops. Pass it to slow calls.
- `use`, the module's services, as in a handler. Jobs, like handlers, call services and never extension points.
- `api`, to call installed modules. A job runs as the system actor, with `job:<module>.<name>` as the reason, so permission checks pass and logs say which job acted.
- `logger`, scoped to the job and the try.

A job can run more than once: a try that crashes the process, or that outlives its lease, runs again. Write jobs so a second run does no harm, for example by checking whether the digest for that week was already sent.

## Queue a job

Services queue the module's own jobs with `jobs.enqueue()`:

```ts
const digests = defineService(feedback, {
  setup: ({ jobs, transaction, model }) => ({
    async subscribe(userId: string) {
      await transaction(async () => {
        await model.subscriptions.insert({ userId })
        await jobs.enqueue(sendDigest, { userId }, { delayMs: 60_000 })
      })
    },
  }),
})
```

- `enqueue(job, input, { delayMs })` or `{ runAt: date }` returns `{ id }`, a `job_` NanoID.
- **Inside `transaction()`**, the job is stored once the transaction commits, and dropped if it rolls back. A job never runs for a change that was never stored.
- A module queues only its own jobs. To start another module's work, call its operations.
- Queuing a job the app hasn't registered, or input its schema refuses, throws. Both are bugs in the module.

## Schedules

`schedule` takes five fields: minute, hour, day of month, month and day of week, in UTC. Each field takes `*`, a number, a range `1-5`, a list `1,15` and a step `*/15`. Sunday is 0 or 7. When both day fields are restricted, a day matching either one runs the job, as in cron.

Each slot runs once across every instance that shares the store. Slots are counted from when the instance starts, so a slot missed while no instance was running is skipped. A check that comes late, such as after the process was paused, still runs the latest slot it missed, if that slot is less than a day old.

## Stores and workers

```ts
import { sqlite, sqliteJobs } from "@def9/sqlite"

export default defineConfig({
  database: sqlite(),
  jobs: { store: sqliteJobs() },
  modules: [feedback()],
})
```

| Setting | Default | What it does |
| --- | --- | --- |
| `store` | `memoryJobs()` | Where queued jobs live. The memory store loses them when the app stops and doesn't share them between instances, so use `sqliteJobs()` in production. |
| `worker` | `true` | Whether this instance runs jobs and fires schedules. Set `false` for instances that only queue them. |
| `concurrency` | 5 | How many jobs this instance runs at once. |
| `pollMs` | 1000 | How often the worker checks for due jobs. A job queued in the same instance starts at once. |

`sqliteJobs()` keeps jobs in the app's database, in tables of its own with their own migrations in the `def9_jobs_migrations` ledger. They apply before module migrations, at startup or with `def9 migrate`, and drift checks know them.

A worker **claims** a due job with a lease that lasts the job's `timeoutMs` plus 30 seconds. If the instance stops in the middle, another one takes the job once the lease ends, as a new try. A job that fails for good stays in the store with its error, and the log records it at `error` level.

When the app stops, the worker stops claiming, gives running jobs up to 10 seconds to finish, then aborts their signals.

## Running jobs yourself

`app.jobs.run()` runs every job that is due, and any that become due while it runs, then resolves with how many tries it made. Use it in tests, in scripts, and on hosts without a long-running process, called from the host's own cron. `run({ now })` stands in a time for schedules and due times:

```ts
const app = createApp(config)
await app.start()
await app.jobs.run({ now: new Date("2030-01-01T03:00:00Z") })
```

## Writing a store

A store implements `JobStore` from `def9/adapters`: `enqueue`, `claim`, `complete`, `retry`, `fail` and `claimSchedule`, described in the type. `claim` and `claimSchedule` must each be one atomic step, so two instances never take the same job or slot. `complete`, `retry` and `fail` change a job only while its `attempts` still equal the try's, so a try whose lease another instance took over changes nothing. Run `packages/def9/tests/support/job-store.ts` against every store.
