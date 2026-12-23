---
"@def9/postgres": patch
"@def9/core": patch
"@def9/cli": patch
---

Keep an app's data in Postgres with the new `@def9/postgres` package. Set `database: postgres()` in the config and the address in `DEF9_POSTGRES_URL`. Modules, models and generated migrations work as they do on SQLite, and `postgresJobs()` stores background jobs. An app still runs on one server at a time, and Def9 doesn't move data between databases.

On Postgres, the function you pass to `transaction()` may run more than once, so change nothing but the database in it.

Generated index names now have at most 63 characters, the most Postgres allows. Existing indexes keep their names.
