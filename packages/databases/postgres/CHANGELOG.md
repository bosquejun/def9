# @def9/postgres

## 0.1.7

### Patch Changes

- @def9/core@0.1.7

## 0.1.6

### Patch Changes

- Updated dependencies [f76f91d]
- Updated dependencies [ee6c5ca]
- Updated dependencies [bd20c85]
- Updated dependencies [2df0bf7]
- Updated dependencies [69c2488]
  - @def9/core@0.1.6

## 0.1.5

### Patch Changes

- 893c8da: Keep an app's data in Postgres with the new `@def9/postgres` package. Set `database: postgres()` in the config and the address in `DEF9_POSTGRES_URL`. Modules, models and generated migrations work as they do on SQLite, and `postgresJobs()` stores background jobs. An app still runs on one server at a time, and Def9 doesn't move data between databases.

  On Postgres, the function you pass to `transaction()` may run more than once, so change nothing but the database in it.

  Generated index names now have at most 63 characters, the most Postgres allows. Existing indexes keep their names.

- Updated dependencies [893c8da]
- Updated dependencies [44ef482]
- Updated dependencies [6c4b150]
- Updated dependencies [fe93558]
- Updated dependencies [834bf5e]
  - @def9/core@0.1.5
