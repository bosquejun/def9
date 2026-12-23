---
"@def9/core": patch
---

Handlers and services can tell an app without organizations from one with them: `tenant.implicit` is `true` in the one tenant that every call of a single-tenant app runs in. Use it in a module that treats a person and an organization differently, such as one that charges either.
