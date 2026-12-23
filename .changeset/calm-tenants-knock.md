---
"@def9/core": patch
---

`def9 check`, `def9 build` and startup now report a `resource()` whose model has `tenant: true` unless its contract sets `tenant: "required"`. Before, the check passed, but calls without a tenant answered `500`: every call when the contract left `tenant` out, and with `"optional"` those that named none in an app with organizations. If you see the new error, set `tenant: "required"` in the resource's `defineContract()`, or remove `tenant: true` from the model. Other operations in that contract can still set `tenant: "optional"` themselves.
