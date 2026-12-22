---
"@def9/core": patch
"@def9/http": patch
"@def9/fastify": patch
"@def9/client": patch
---

Let people safely send a request again after a lost connection. Declare a mutation with `idempotent: true`, and Def9 runs it once for each `Idempotency-Key` and gives repeats the first answer. `@def9/client` adds a key and retries on its own, and takes your own `idempotencyKey` for a "Try again" button. Def9 keeps the answers in the app's database for a day, which `idempotency: { keepFor }` in the config changes.

An app with such an operation gets one more migration, for the table that holds the answers. Leave the option off for operations that return a secret, because the answer is stored.
