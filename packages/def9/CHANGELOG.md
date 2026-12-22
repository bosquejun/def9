# @def9/core

## 0.1.4

### Patch Changes

- 3883bb3: Coding agents can now find the docs for the version of Def9 you have installed. `@def9/core` includes them as Markdown, and `def9 create` and `def9 init` add a short block to `AGENTS.md` that says where they are, which commands to run and what is easy to get wrong. Your own text in the file stays as it is. If you have a `CLAUDE.md`, `def9 init` prints the line to add to it, because Claude Code otherwise skips `AGENTS.md`.

  `def9 upgrade` keeps the block up to date. To add it to an app you already have, upgrade and then run `npx def9 init`.

- afe4a83: `def9 check`, `def9 build` and startup now report a `resource()` whose `create` could never work, because its model has a column that nothing fills. Before, the check passed and every create answered `500`. If you see the new error, give the column a default, such as `.nullable().default(null)`, or leave `create` out of the resource's `operations`.

## 0.1.3

No changes in this release.

## 0.1.2

### Patch Changes

- 53337f5: `def9 check` and `def9 build` now fail when an operation has no handler, and name each one. Before, both passed and the app stopped at startup.
- 0e1209b: The package pages on npm link to the documentation at [def9.dev](https://def9.dev).
- 1f1e72b: The package pages on npm say more plainly what Def9 is, and the packages have keywords, so they're easier to find.

## 0.1.1

### Patch Changes

- d7486e9: The core package is now `@def9/core`, because npm doesn't allow the name `def9`. Import from `@def9/core`, `@def9/core/server` and `@def9/core/migrations`. The command is still `def9`. Version 0.1.0 can't be installed, so start from this one.

## 0.1.0

### Minor Changes

- 4407c34: First developer preview: typed modules on Fastify and SQLite, with auth, organizations, an optional React admin, a typed client and the `def9` CLI.
