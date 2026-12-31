---
"@def9/core": minor
"@def9/admin": minor
"@def9/http": minor
---

For framework adapters that serve the admin themselves:

- `buildAdmin()` can write the admin to a folder you choose, with `outDir` and `workDir`.
- `developAdmin()` works without a port or an API address, for a framework that passes requests on to it. Hot reload then works through that framework too.
- `findAdminPath()` returns where the app serves the admin, or `undefined` when it has none or turned it off.
- `pageHeaders` in `@def9/http` has the admin's security headers.
