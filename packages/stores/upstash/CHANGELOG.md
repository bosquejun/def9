# @def9/upstash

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
- ffbc796: Cache slow results in your services. Define a cache with `defineCache()`, then call `cache.remember()` to reuse a value and `cache.delete()` to drop one that changed. Values are kept in memory unless you set `cache: { store }` in the config. The new `@def9/redis` package keeps them in Redis or Valkey, and `@def9/upstash` in Upstash.
- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/core@0.3.0
