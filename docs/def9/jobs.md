# Jobs

A **job** is background work a module defines: sending a digest, syncing with a payment provider, deleting expired tokens. A service queues it, or it runs on a schedule. Each instance of the app runs the jobs that are due, retries failures and keeps queued jobs in a store.

Listeners for [events](composition.md#events-and-listeners) run as jobs too, under the name `listener:<name>`, so everything below about stores, retries and leases applies to them.

## Define a job

See [Background jobs and events](../../apps/docs/content/docs/%28guide%29/jobs-and-events.mdx) for usage and options.

- **The name** is stored with every queued run as `feedback.sendDigest`. A run queued under a name the app no longer registers stays in the store and is never run.
- **Input** is checked when it's queued and again when it runs. Values must survive JSON, so queue ISO strings, not dates.
- **Jobs, like handlers,** call services and never gaps.
- **`run` gets the job's `id`**, the one `jobs.enqueue()` returned. It stays the same on every try, so it works as an idempotency key for outside services.
- **A job runs as the system actor**, with `job:<module>.<name>` as the reason, so logs say which job acted.

## Queue a job

- **Inside `transaction()`**, the job is stored once the transaction commits, and dropped if it rolls back.
- **A module queues only its own jobs.** To start another module's work, call its operations.
- **Queuing a job the app hasn't registered**, or input its schema refuses, throws. Both are bugs in the module.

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

| Setting       | Default        | What it does                                                                                                                                                              |
| ------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `store`       | `memoryJobs()` | Where queued jobs live. The memory store loses them when the app stops and doesn't share them between instances, so use `sqliteJobs()` or `postgresJobs()` in production. |
| `worker`      | `true`         | Whether this instance runs jobs and fires schedules. Set `false` for instances that only queue them.                                                                      |
| `concurrency` | 5              | How many jobs this instance runs at once.                                                                                                                                 |
| `pollMs`      | 1000           | How often the worker checks for due jobs. A job queued in the same instance starts at once.                                                                               |

`sqliteJobs()` and `postgresJobs()` keep jobs in the app's database, in tables of their own with their own migrations in the `def9_jobs_migrations` ledger. They apply before module migrations, at startup or with `def9 migrate`, and drift checks know them.

A worker **claims** a due job with a lease that lasts the job's `timeoutMs` plus 30 seconds. If the instance stops in the middle, another one takes the job once the lease ends, as a new try. A job that fails for good stays in the store with its error, and the log records it at `error` level.

When the app stops, the worker stops claiming, gives running jobs up to 10 seconds to finish, then aborts their signals.

## Running jobs yourself

`app.jobs.run()` runs every job that is due, and any that become due while it runs, then resolves with how many tries it made. `run({ now })` stands in a time for schedules and due times.

## Writing a store

A store implements `JobStore` from `@def9/core/adapters`: `enqueue`, `claim`, `complete`, `retry`, `fail` and `claimSchedule`, described in the type. `claim` and `claimSchedule` must each be one atomic step, so two instances never take the same job or slot. `complete`, `retry` and `fail` change a job only while its `attempts` still equal the try's, so a try whose lease another instance took over changes nothing. Run `packages/def9/tests/support/job-store.ts` against every store.
