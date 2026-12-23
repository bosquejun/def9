# Support Postgres

Design decision accepted on 23 December 2026, and built the same day. [The data layer notes](../def9/data-layer.md#postgres) describe how it works, and [Results](#results) has the evidence. [Idempotent mutations](idempotency.md) come next.

An app switches to Postgres by changing its config. Modules, migrations and seeders run unchanged, and the work stays inside a new adapter. Question any change to the core or a module that the adapter seems to need.

## Scope

The first version supports one app server with a Postgres database, for new apps. It leaves out:

- **Several app servers.** They need [shared rate limits](../def9/security.md#where-counts-are-kept) first.
- **Moving data from SQLite to Postgres.** The docs say so.
- **A database question in the create command.** New apps start on SQLite, and a docs page shows how to switch.

## Decisions

| Area | Decision |
| --- | --- |
| Package | `@def9/postgres`, with `postgres()`, `postgresJobs()` and `DEF9_POSTGRES_URL`. It uses the `pg` driver through Kysely. |
| Storage | The same table names and column types as SQLite: dates and JSON as text, booleans as 0 and 1. This replaces the plan in [the data layer notes](../def9/data-layer.md) for one schema per module, `timestamptz`, `jsonb` and `boolean`. |
| Numbers | The adapter creates `integer` columns as 64-bit and `real` as double precision, because Postgres versions of both are smaller than SQLite's. |
| Text order | Text sorts by raw character order, as in SQLite, so lists and cursors agree on both databases. |
| Transactions | Serializable isolation. The adapter reruns a transaction that loses a conflict a few times. A `transaction()` callback may therefore run more than once, which the docs tell module authors. |
| Refused writes | A savepoint around each write in a transaction. Postgres otherwise cancels the whole transaction after a duplicate, and auth's `ensure()` catches one and carries on. |
| Migrations | Published modules use only Kysely's schema and query builder, with `text`, `integer` and `real` columns. An app's own migrations may use anything. |
| Seeders | They call operations with `app.api(module).asSystem("seed")` and check what exists before adding to it. The [sample's seeder](../../apps/sample/src/seed.ts) writes to its table through `sqliteDb()` today, so rewrite it. |

## Check first

1. Run the auth and organizations migrations on Postgres before building the rest. That the core and modules need no changes comes from reading the code, not from running it.
2. Postgres allows 63 bytes in an index name, and `indexName()` in the core has no limit. Decide whether to shorten generated names there.

## Tests

Run the adapter, auth, organizations and security suites on a real Postgres server, in CI and through Docker locally. PGlite has a single connection, so it would hide races. Keep `bun run test` on SQLite alone, so contributors don't need Docker.

## Evidence required

1. The same modules, migrations and seeder pass on both databases, with every published module's migrations run on each.
2. Two requests that conflict, such as the last two admins giving up their role at once, leave the same result as on SQLite.
3. A transaction that loses a conflict is rerun, and queues its jobs and events once.
4. The job store passes `packages/def9/tests/support/job-store.ts`.
5. Generated migrations, pending checks and drift checks work, and drift is empty after a fresh migration.
6. A new app follows the docs page from SQLite to Postgres and starts.

In the same change, update the data layer notes, the roadmap, the preview scope and the comparison pages in `apps/docs`.

## Results

Checked on 23 December 2026 with Postgres 17.

1. `bun run test:postgres` runs the adapter, database, auth, organizations, security and sample suites on Postgres. Apart from the adapter's own, the same suites run on SQLite. All nine published migrations ran on each. The [seeder](../../apps/sample/tests/seed.test.ts) adds its rows once on both.
2. [Two last admins](../../packages/modules/auth/tests/last-admin.test.ts) giving up their role at once leave one admin on both.
3. [Conflicts](../../packages/databases/postgres/tests/conflicts.test.ts) rerun a losing transaction, and its events arrive once.
4. The job store passes the shared suite, through [`tests/databases`](../../tests/databases/tests/jobs.test.ts).
5. Generated migrations, pending checks and drift checks pass in `tests/databases`, with no drift after a fresh migration.
6. `bun run check:postgres` makes an app with npm, follows [the page](../../apps/docs/content/docs/%28guide%29/postgres.mdx) from SQLite to Postgres, and starts it. It also restores a backup and signs in to the result.

The core and modules needed one change: `indexName()` now shortens long names. Not checked: Postgres versions other than 17, hosted providers, and connections over TLS.
