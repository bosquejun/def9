# @def9/cli

## 0.1.3

No changes in this release.

## 0.1.2

### Patch Changes

- 53337f5: `def9 check` and `def9 build` now fail when an operation has no handler, and name each one. Before, both passed and the app stopped at startup.

## 0.1.1

### Patch Changes

- d7486e9: The core package is now `@def9/core`, because npm doesn't allow the name `def9`. Import from `@def9/core`, `@def9/core/server` and `@def9/core/migrations`. The command is still `def9`. Version 0.1.0 can't be installed, so start from this one.

## 0.1.0

No changes in this release.
