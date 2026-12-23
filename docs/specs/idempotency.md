# Idempotent mutations

Design decision accepted on 23 December 2026, and built the same day as the first step of billing. Checkout is its first real use. See [Results](#results).

A caller that loses the response can safely send the same request again. While a key is kept, Def9 never runs the operation twice for it. Double-clicks are a separate problem: they send two requests, so disable the button in the interface.

## Behavior

| Area | Decision |
| --- | --- |
| Contract | A mutation opts in with `idempotent: true`. Queries and `public` operations can't. |
| Key | An optional `Idempotency-Key` header. Without it, the operation runs as it does today. A key belongs to one caller, tenant and operation. |
| Client | `@def9/client` creates a key for each call and retries a dropped connection with it. A caller can pass its own `idempotencyKey`. Checkout should, because "Try again" after a failure otherwise makes a new key and could charge twice. |
| Replay | The same key and input return the saved answer, for a success or a declared error. To try again after a declared error, use a new key. |
| Refused requests | Requests refused before the handler runs, such as bad input or no permission, don't use up the key. |
| Crash or unexpected error | The caller gets an "outcome unknown" error with its own code. The operation isn't run again. |
| Conflicts | The same key with other input returns `422`. While the first request is running, it returns `409`. |
| Unsupported operation | A key sent to an operation that doesn't opt in returns `400`, so nobody relies on protection they don't have. |
| Access and limits | A replay checks permissions first and counts towards rate limits. |
| Reach | HTTP requests only at first. Calls between modules ignore keys. |

## Storage

- Keys always live in the app's own database. The marker below has to be written in the handler's transaction, so a separate store can't hold them.
- Def9 stores a hash of the input and the whole answer. Both are deleted after 24 hours, which one app-wide setting changes. After that the key counts as new.
- When a handler uses `transaction()`, the core also writes a marker in it. If the app then stops, the marker proves that something was saved, though not that the handler finished.
- Def9 can't wrap the whole handler in a transaction, because a transaction belongs to one module and must not hold slow work.

## Secrets

- Setting or clearing a session in an idempotent mutation throws, so no session token is stored.
- Def9 can't detect other secrets in an answer. The docs tell authors not to opt in where a one-time secret is returned, as creating an API key, a password reset token or an invite does.

## Known limits

- Without `transaction()` there is no marker, and the caller only learns that the outcome is unknown.
- A very slow request looks like a crashed one. After a time limit Def9 reports "outcome unknown". If the request finishes later, retries get its real answer.

## Evidence required

Run these on SQLite and Postgres:

1. Two simultaneous requests with one key run the operation once.
2. Stopping the app before, during and after the handler's transaction never causes a second run.
3. One caller, tenant or operation never gets another's answer for the same key.
4. A replay after losing a permission is refused.
5. The client retries a dropped connection with the same key and returns the first answer.

## Results

Built in the core on 23 December 2026. All five pieces of evidence hold on SQLite and on Postgres 17, on Node and Bun.

| Evidence | Test |
| --- | --- |
| 1 | [Twenty requests at once](../../tests/databases/tests/idempotency.test.ts), spread over two copies of the app on one database, run the handler once |
| 2 | The same file stops a real process with `SIGKILL` before, during and after the transaction. The handler never runs again, and `saved` matches what the database holds. |
| 3 and 4 | The same file, for callers, tenants, operations and a permission that was taken away |
| 5 | [A proxy that cuts the connection](../../tests/client/tests/idempotency.test.ts) after the app has answered |

What differs from the plan:

- **No change to the database adapters.** The operations that models use were enough.
- **`saved` can be `null`**, when the database fails too and nobody can tell.
- **The time limit** for a slow request is one minute, and isn't a setting.
- **`resource()` operations** can't opt in yet.
