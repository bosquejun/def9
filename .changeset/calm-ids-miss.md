---
"@def9/core": patch
---

A service that looks up an ID in the wrong format, such as `nope` for a model with `idPrefix: "bmk"`, now gets the same answer as for an ID that doesn't exist: `findById()` returns `null`, and `update()` and `delete()` return `false`. Before, all three threw a `ZodError`, and the app answered `500 INTERNAL` unless you checked the ID first. An invalid `where`, `select` or column value still throws.
