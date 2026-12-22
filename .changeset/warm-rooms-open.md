---
"@def9/core": patch
---

`def9 check`, `def9 build` and startup now report a `resource()` whose `create` could never work, because its model has a column that nothing fills. Before, the check passed and every create answered `500`. If you see the new error, give the column a default, such as `.nullable().default(null)`, or leave `create` out of the resource's `operations`.
