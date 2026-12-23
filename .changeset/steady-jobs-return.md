---
"@def9/core": patch
---

A background job's `run` now receives its `id`, which stays the same on every try. Pass it to services such as payment providers as an idempotency key, so a retry doesn't repeat the work.
