---
"@def9/core": minor
"@def9/vite": minor
"@def9/fastify": minor
"@def9/http": minor
"@def9/cli": minor
---

A module can bring its own frontend. Point its new `site` loader at a file that exports `viteSite()` from the new `@def9/vite` package, and the app serves that Vite app at `/` or any other path, next to the API and the admin. `def9 build` bundles it, and `def9 develop` serves it with hot reload.
