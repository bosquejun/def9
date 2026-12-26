# @def9/upstash

## 0.3.0

### Patch Changes

- 881e3ab: Every Def9 adapter has the npm keyword `def9-adapter`, and says what it connects an app to in its `package.json`, such as `"def9": { "category": "cache" }`.
- 552c630: Every Def9 module and adapter now has the npm keyword `def9`, so one search finds them all, and its `package.json` says which of the two it is, its ID and what it extends.
- 04aa268: Cache slow results in your services. Define a cache with `defineCache()`, then call `cache.remember()` to reuse a value and `cache.delete()` to drop one that changed. Values are kept in memory unless you set `cache: { store }` in the config. The new `@def9/redis` package keeps them in Redis or Valkey, and `@def9/upstash` in Upstash.
- Updated dependencies [a928990]
- Updated dependencies [04aa268]
- Updated dependencies [263148f]
  - @def9/core@0.3.0
