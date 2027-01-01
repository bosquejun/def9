# @def9/vite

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

### Minor Changes

- 0cbbdf7: A module can bring its own frontend. Point its new `site` loader at a file that exports `viteSite()` from the new `@def9/vite` package, and the app serves that Vite app at `/` or any other path, next to the API and the admin. `def9 build` bundles it, and `def9 develop` serves it with hot reload.

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0
