# @def9/postgres

## 0.11.0

### Patch Changes

- @def9/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [8ea7900]
  - @def9/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [7953f46]
  - @def9/core@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [341f2bf]
  - @def9/core@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [8416f4e]
- Updated dependencies [2040664]
- Updated dependencies [d017441]
- Updated dependencies [9f444e2]
  - @def9/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [34b7769]
  - @def9/core@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [9a068a6]
  - @def9/core@0.4.0

## 0.3.0

### Patch Changes

- ffbc796: Every Def9 adapter has the npm keyword `def9-adapter`, and says what it connects an app to in its `package.json`, such as `"def9": { "category": "cache" }`.
- ffbc796: Every Def9 module and adapter now has the npm keyword `def9`, so one search finds them all, and its `package.json` says which of the two it is, its ID and what it extends.
- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/core@0.3.0

## 0.2.2

### Patch Changes

- @def9/core@0.2.2

## 0.2.1

### Patch Changes

- @def9/core@0.2.1

## 0.2.0

### Patch Changes

- 41936c4: Search the admin from one dialog, opened with ⌘K or Ctrl+K. It finds pages, actions and records. Modules add their own with `search` in `defineAdmin()`, and nav items take `keywords`.

  Models and resources can declare `search`, the text fields `findMany({ search })` looks in, ignoring case and accents. Auth, organizations, billing and feedback now do, so their list operations take a `search` input. Billing's matches part of a name or email.

  Each of those modules adds a migration, and Def9 fills the new column for existing rows when the app starts. **If your app owns a module's tables** (`migrations: "app"`), add a nullable `searchText` text column to them in a migration of your own. A database adapter of your own must handle the `contains` and `missing` read options.

- Updated dependencies [71d79b2]
- Updated dependencies [78c9bd7]
- Updated dependencies [41936c4]
- Updated dependencies [1821b6d]
  - @def9/core@0.2.0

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
