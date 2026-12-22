---
"@def9/core": patch
---

`def9 check`, `def9 build` and startup now report a `resource()` whose model has `tenant: true` when its contract doesn't declare `tenant`. Before, the check passed and every call to the resource answered `500`. If you see the new error, add `tenant: "required"` to the resource's `defineContract()`, or remove `tenant: true` from the model.
