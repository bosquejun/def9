# What an app on Vercel has to set up

Type: grilling
Status: resolved
Blocked by: 06, 08, 09, 19

## Question

Which parts of Def9 work on Vercel, which work differently and which don't, and how does someone find out before their users do?

- **What isn't there:** SQLite, and everything kept in memory: [rate limits](../../../docs/def9/security.md#where-counts-are-kept), caches and queued jobs. When a config uses one, does the build fail, does the app refuse to start, or does only the log complain?
- **Rate limits need a store that copies share,** and Def9 has none yet. Should it be in Postgres, in Redis, or both, and is building it part of this effort?
- **Postgres:** an app needs a pooler's address for requests and a direct one for migrations, and Def9 has a setting for one. How many connections does each copy open? Idle ones have to close before a copy is paused, which takes [the `pg` pool](../../../packages/databases/postgres/src/dialect.ts) that the adapter keeps to itself.
- **Many copies at once:** Def9 runs a transaction that Postgres keeps refusing [alone](../../../packages/databases/postgres/src/transactions.ts), but only within one copy. Is that enough when several copies write to the same rows?
- **The steps:** the database, variables, migrations, the setup token, and the schedule for jobs. Which can Def9 do, and which does someone click?
- **Preview deployments:** a database of their own, or none? A preview also refuses to start until its database is migrated. What must never run in them, such as billing's jobs? How do people sign in with Google or GitHub there?
- **What the docs promise:** [Deploy](../../../apps/docs/content/docs/%28guide%29/deploy.mdx) supports one server today. What does support for Vercel include?

## Answer

Postgres, two addresses, a few variables and a schedule. A build on Vercel stops when the config uses something that can't work there. Decided with the developer on 28 December 2026.

- **What can't work,** such as SQLite, and jobs or rate limits kept in memory, stops the build, which says what to use instead. Def9's own cache in memory works in each copy by itself, so it only gets a warning.
- **Rate limits** get a store in Postgres, which is part of this effort. Redis stays optional.
- **Postgres** takes two addresses: the pooler's for requests, and a direct one for migrations. Each copy opens few connections and closes idle ones before it's paused. This changes the earlier advice to use only Neon's direct address, for apps on Vercel.
- **Many copies at once** can still refuse each other's transactions. Whether Def9's retries are enough is for the trial on Vercel.
- **The steps** in the docs: the database, the variables with the setup token and the secret for jobs, the build script `def9 migrate && next build`, and the schedule.
- **Previews** need a database of their own, or one that only previews share. Def9 can't tell for sure which database is production's, so the docs show how to set this up. Scheduled jobs don't run there. Google and GitHub usually refuse a preview's address.

Nothing ran on Vercel.
