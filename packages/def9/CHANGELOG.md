# @def9/core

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
