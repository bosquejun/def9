---
"@def9/core": minor
"@def9/admin": minor
"@def9/cli": minor
---

`admin({ enabled: false })` runs the app as a server without a frontend. `def9 build` skips the admin's browser files, nothing is served at `/admin`, and the log gives a setup token instead of a link. The module's API, permissions and stored settings stay, so you can turn it back on later.
