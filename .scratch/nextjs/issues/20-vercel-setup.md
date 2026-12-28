# What an app on Vercel has to set up

Type: grilling
Status: open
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
