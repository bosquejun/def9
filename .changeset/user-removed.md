---
"@def9/core": minor
"@def9/auth": minor
---

Auth emits `userRemoved` once someone's account is removed, so your app can clean up what other modules keep for them. If you use billing without organizations, listen for it and call `cancelCustomer`, or Stripe keeps charging someone whose account is gone. See [Without organizations](https://def9.dev/docs/billing#without-organizations).

A `resource()` can now take `afterRemove` next to its `model` and `policy` in `defineHandlers()`. It runs once a row is deleted, and never for a removal that was refused.
