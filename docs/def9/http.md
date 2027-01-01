# HTTP layer

Def9’s REST adapter includes `data`, `error`, and `meta` in every JSON envelope.

## Success

See [Errors and HTTP format](../../apps/docs/content/docs/%28reference%29/http.mdx) for the envelopes. `data` contains the handler result validated by the operation's `output` schema. For a paginated result, the schema validates the page's items.

## Errors

- **Real HTTP status codes.** Never a 200 with an error inside, so caches, proxies and logs stay correct.
- **`details`** is typed per code. Validation errors use `details.issues`.
- **`requestId`** is also sent as a response header, so support requests can quote it.

### Module errors

Module-specific errors live under `defineContract({ errors })`. Each definition has an error kind, a default public message, and an optional Zod schema for details.

```ts
defineContract({
  errors: {
    ALREADY_VOTED: error({
      kind: 'conflict',
      message: 'You already voted on this item',
      details: z.object({ itemId: z.string() }),
    }),
  },
  operations: {
    submitVote: mutation({ /* ... */, errors: ['ALREADY_VOTED'] }),
  },
})
```

Each operation lists its public error codes. Services can use `throw appError(code, message, details)` with the helper from `defineService` setup. Def9 infers the codes and details from the module contract. The message passed to `appError()` is public. The runner exposes it after checking that the operation declares the code and validating the details. Errors raised with `throw ctx.error(code, details)` use the contract’s default message.

The REST adapter maps the kind to a status. For example, `bad_request` becomes 400, `forbidden` becomes 403, `not_found` becomes 404, and `conflict` becomes 409. OpenAPI uses the same mapping to document each operation’s declared codes and details schemas. In-process callers receive the public code, kind, message, and details.

The feedback contract declares `FEEDBACK_NOT_FOUND` with `kind: 'not_found'`. A module can also opt in to the built-in codes `NOT_FOUND`, `ALREADY_EXISTS`, `INVALID_REFERENCE` and `IN_USE` by listing them in the operation’s `errors`.

### Core errors

The reference is Scalar, styled with Def9's tokens in `packages/frameworks/fastify/src/reference/`. That folder copies the colors from `packages/ui/src/styles/globals.css`, and a test fails when they differ. Its fonts and icon are inlined, so the page asks no other server for them.

The Scalar reference groups operations by module. A module whose contract comes from [`combineContracts()`](contract.md#combining-contracts) gets a section for each feature nested under it, in the order the contracts are listed. A feature with a single operation is listed directly under the module instead. The document is OpenAPI 3.2, whose `parent` tags describe the nesting.

A badge on each operation shows who can call it, read from its `auth`: "Public", "Signed in", or the permission it needs, such as `auth:users.list`. An ownership policy can narrow this further and isn't shown. The document carries badges in Scalar's `x-badges` extension, which other OpenAPI viewers ignore.

The Scalar reference documents the framework responses automatically. All operations show `400 VALIDATION_FAILED` and `500 INTERNAL`. Sign-in-required operations show `401 UNAUTHENTICATED`, and permission-protected operations also show `403 FORBIDDEN`. Rate-limited operations show `429 RATE_LIMITED` with its `Retry-After` header. Routes that accept a body also document `400 INVALID_JSON`, `413 PAYLOAD_TOO_LARGE` and `415 UNSUPPORTED_MEDIA_TYPE`, and routes ending in `/{id}` document `414 URI_TOO_LONG`.

These codes are reserved. Module error codes can't reuse them.

[The reference](../../apps/docs/content/docs/%28reference%29/http.mdx) lists every code with its status. `GAP_FAILED` (500) is for a [gap](composition.md#gaps-and-bindings) whose binding or default threw, or returned the wrong shape, and `details.gap` names it. `EXTENSION_FAILED` (500) is for an [addition](composition.md#extensions) that threw. `EXTENSION_REFUSED` (403) is for one that refused, with its reason as the message. For both, `details.extension` names the addition. OpenAPI documents each code only on operations that can answer with it.

A body must be JSON nested at most 100 levels, or the request gets `400 INVALID_JSON`.

Unexpected exceptions and invalid error details produce an `INTERNAL` response.

## Repeated requests

`idempotent: true` on a mutation lets a caller send it again with the same `Idempotency-Key`. [The reference](../../apps/docs/content/docs/%28reference%29/http.mdx) covers the header and its codes, and [the decision](../specs/idempotency.md) covers how it works and how it was tested.

- The core keeps the answers in `def9_idempotency_keys`, in the database of the module, with a migration ledger of its own. It uses the adapter operations that models use, so an adapter needs nothing extra.
- A request claims its key by inserting a row whose ID is a hash of the caller, tenant, operation and key. The unique ID decides between requests at the same moment, also between two copies of the app.
- Only transports pass a key. Calls between modules ignore it, so nothing nested can answer from a stored result.

## Query inputs

A `GET` carries its input in the URL, where everything is text. Def9 reads each parameter as the type its input schema asks for, as [the reference](../../apps/docs/content/docs/%28reference%29/http.mdx) shows.

- A schema that also accepts plain strings gets the text unchanged, so `z.union([z.string(), z.number()])` never sees a number.
- Text that doesn't fit, such as `?open=1`, fails with `VALIDATION_FAILED`. So does a repeated parameter that isn't a list.
- `?tag=` is an empty list. `null` has no form in a URL. Make the field optional instead.
- A query whose input needs an object, or a list of them, stops the app at startup. Flatten the field, or declare a mutation.

## Pagination

Set `paginate: true` on a query with an array output. If the contract declares an entity, you can omit `output` to use its array schema. Def9 accepts `cursor` and `limit` as flat query parameters. Handlers receive their parsed values as `input.pagination.cursor` and `input.pagination.limit`. Other input fields retain their declared shape. The first page omits `cursor`. The page size defaults to 20 and accepts integers from 1 through 100.

Pass `input.pagination` to `model().findMany({ select, orderBy, pagination })` and return its result from the handler. Supply one sort column containing strings or numbers. Def9 adds the model’s string primary key as an ascending tie-breaker, fetches one extra row, and builds the next cursor. For custom data sources, `page()` from `@def9/core/server` builds a page from rows fetched with a one-row lookahead. See the [feedback service](../../packages/modules/feedback/src/server/services.ts).

The response includes `meta.pagination`.

```json
{ "pagination": { "nextCursor": "WzIsImZi…", "hasMore": true } }
```

Send `meta.pagination.nextCursor` back as the `cursor` input with the same filters. Treat the cursor as an opaque string. A final or empty page has `nextCursor: null` and `hasMore: false`.

## Health check

`GET /api/health` says whether the app can serve requests. It is public, isn't versioned, and is never cached.

| Situation                                               | Status | Body                        |
| ------------------------------------------------------- | ------ | --------------------------- |
| Working                                                 | 200    | `data: { "status": "ok" }`  |
| Running, but a database doesn't answer within 3 seconds | 503    | `error.code: "UNAVAILABLE"` |

The response never says why. The reason is in the app's log, under the response's `requestId`. Successful checks aren't logged, so a monitor's calls don't bury other requests.

Use it for uptime monitors and for load balancers that decide where to send traffic. Don't use it to decide when to restart the app: a restart doesn't fix a database outage, so every instance would restart in a loop.

A database adapter takes part by implementing `ping()`, the smallest read that reaches the database. Def9 skips a connection without one.

## Stopping the app

On `SIGTERM` or `SIGINT` the generated server entry stops accepting connections, lets requests in progress finish, closes the databases, and exits. Requests still open after 8 seconds are cut off and the app logs a warning. Change that with `fastify({ shutdownTimeoutSeconds })` or `DEF9_SHUTDOWN_TIMEOUT_SECONDS`, and keep it below the time your platform waits before it kills the process, which is 10 seconds for Docker. A custom `src/server.ts` gets the same with `app.run()`. With `app.start()` it has to call `app.close()` itself.

By default, a Fastify client has about 30 seconds to send a whole request, or it gets `408 REQUEST_TIMEOUT`. There is no limit on how long a handler runs.

## The client

Every call returns `{ data, meta }` and throws a typed `Def9Error` on failure, both through [`@def9/client`](client.md) and in process through `ctx.api()`.

## Exceptions

- **File transfers** stream the upload body or the download response. Only downloads skip the success envelope. A [webhook](contract.md#webhooks) is an operation and answers with the envelope.
- **MCP tools** return `data` and `meta` as structured content. Errors become tool errors carrying the same `code`, `message` and `details`.
