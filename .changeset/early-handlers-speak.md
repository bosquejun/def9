---
"@def9/core": patch
"@def9/cli": patch
---

`def9 check` and `def9 build` now fail when an operation has no handler, and name each one. Before, both passed and the app stopped at startup.
