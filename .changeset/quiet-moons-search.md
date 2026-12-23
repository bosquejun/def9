---
"@def9/core": patch
"@def9/sqlite": patch
"@def9/postgres": patch
"@def9/admin": patch
"@def9/admin-kit": patch
"@def9/ui": patch
"@def9/auth": patch
"@def9/organizations": patch
"@def9/billing": patch
"@def9/feedback": patch
---

Search the admin from one dialog, opened with ⌘K or Ctrl+K. It finds pages, actions and records. Modules add their own with `search` in `defineAdmin()`, and nav items take `keywords`.

Models and resources can declare `search`, the text fields `findMany({ search })` looks in, ignoring case and accents. Auth, organizations, billing and feedback now do, so their list operations take a `search` input. Billing's matches part of a name or email.

Each of those modules adds a migration, and Def9 fills the new column for existing rows when the app starts. **If your app owns a module's tables** (`migrations: "app"`), add a nullable `searchText` text column to them in a migration of your own. A database adapter of your own must handle the `contains` and `missing` read options.
