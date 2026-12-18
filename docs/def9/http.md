# HTTP layer

Def9’s REST adapter includes `data`, `error`, and `meta` in every JSON envelope.

## Success

```json
{
  "data": [{ "id": "…", "title": "Dark mode" }],
  "error": null,
  "meta": { "pagination": { "nextCursor": "WzIsImZi…", "hasMore": true } }
}
```

- **`data`** contains the handler result validated by the operation's `output` schema. For a paginated result, the schema validates the page's items.
- **`error`** is `null` on success.
- **`meta`** is `null` when there is no response metadata. Paginated successes include `meta.pagination`.

## Errors

```json
{
  "data": null,
  "error": {
    "code": "ALREADY_VOTED",
    "message": "You already voted on this item",
    "details": { "itemId": "…" },
    "requestId": "req_01J…"
  },
  "meta": null
}
```

- **Real HTTP status codes.** Never a 200 with an error inside, so caches, proxies and logs stay correct.
- **`code`** is stable and machine-readable. **`message`** is for people and may change.
- **`data` and `meta`** are `null` on failure.
- **`details`** is typed per code and is `null` when no details are available. Validation errors use `details.issues`.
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

The Scalar reference groups operations by module. A module whose contract comes from [`combineContracts()`](contract.md#combining-contracts) gets a section for each feature nested under it, in the order the contracts are listed. A feature with a single operation is listed directly under the module instead. The document is OpenAPI 3.2, whose `parent` tags describe the nesting.

A badge on each operation shows who can call it, read from its `auth`: "Public", "Signed in", or the permission it needs, such as `auth:users.list`. An ownership policy can narrow this further and isn't shown. The document carries badges in Scalar's `x-badges` extension, which other OpenAPI viewers ignore.

The Scalar reference documents the framework responses automatically. All operations show `400 VALIDATION_FAILED` and `500 INTERNAL`. Sign-in-required operations show `401 UNAUTHENTICATED`, and permission-protected operations also show `403 FORBIDDEN`. Rate-limited operations show `429 RATE_LIMITED` with its `Retry-After` header. Routes that accept a body also document `400 INVALID_JSON`, `413 PAYLOAD_TOO_LARGE` and `415 UNSUPPORTED_MEDIA_TYPE`, and routes ending in `/{id}` document `414 URI_TOO_LONG`.

These codes are reserved. Module error codes can't reuse them.

| Code                 | Status | When                                                                                                    |
| -------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`  | 400    | Input failed the contract's schema. `details.issues` lists each Zod issue with its path.                |
| `UNAUTHENTICATED`    | 401    | The operation needs a user and there isn't one                                                          |
| `FORBIDDEN`          | 403    | The `auth` level or a `can` policy denied the call                                                      |
| `NOT_FOUND`          | 404    | Unknown operation, or a handler that raises its declared `NOT_FOUND` error                              |
| `ALREADY_EXISTS`     | 409    | A [resource](contract.md#resources) write repeats a unique value. `details.fields` names the fields, when known. |
| `IN_USE`             | 409    | A resource's record can't be removed, because others refer to it                                        |
| `INVALID_REFERENCE`  | 422    | A resource write names a record that doesn't exist                                                      |
| `METHOD_NOT_ALLOWED` | 405    | The path exists, but the HTTP method is unsupported. `Allow` lists supported methods.                   |
| `URI_TOO_LONG`       | 414    | The ID in the URL is over 100 characters                                                                |
| `RATE_LIMITED`       | 429    | Too many requests. `Retry-After` gives the seconds to wait. See [Rate limits](security.md#rate-limits). |
| `EXTENSION_FAILED`   | 500    | A binding threw. `details` names the extension point and link.                                          |
| `REQUEST_TIMEOUT` | 408 | The request took over 30 seconds to arrive |
| `HEADERS_TOO_LARGE` | 431 | The request headers are over 16 KiB |
| `UNAVAILABLE` | 503 | The [health check](#health-check) failed |
| `INTERNAL`           | 500    | Anything unexpected. No stack trace or internal message in production.                                  |
| `NETWORK_ERROR` | none | Raised by [the client](client.md#failures) when no answer arrived |
| `INVALID_RESPONSE` | any | Raised by the client when the answer isn't Def9's |

A body must be JSON nested at most 100 levels, or the request gets `400 INVALID_JSON`.

Unexpected exceptions and invalid error details produce an `INTERNAL` response.

## Query inputs

A `GET` carries its input in the URL, where everything is text. Def9 reads each parameter as the type its input schema asks for:

| Schema | URL | Value |
| --- | --- | --- |
| `z.string()` | `?q=5` | `"5"` |
| `z.number()` | `?min=5` | `5` |
| `z.boolean()` | `?open=true` | `true` |
| `z.array(z.string())` | `?tag=a&tag=b` | `["a", "b"]` |
| `z.array(z.string())` | `?tag=` | `[]` |
| `z.coerce.date()` | `?after=2026-01-01T00:00:00Z` | a `Date` |

- A schema that also accepts plain strings gets the text unchanged, so `z.union([z.string(), z.number()])` never sees a number.
- Text that doesn't fit, such as `?open=1`, fails with `VALIDATION_FAILED`. So does a repeated parameter that isn't a list.
- `null` has no form in a URL. Make the field optional instead.
- A query whose input needs an object, or a list of them, stops the app at startup. Flatten the field, or declare a mutation.

## Pagination

Set `paginate: true` on a query with an array output. If the contract declares an entity, you can omit `output` to use its array schema. Def9 accepts `cursor` and `limit` as flat query parameters. Handlers receive their parsed values as `input.pagination.cursor` and `input.pagination.limit`. Other input fields retain their declared shape. The first page omits `cursor`. The page size defaults to 20 and accepts integers from 1 through 100.

Pass `input.pagination` to `model().findMany({ select, orderBy, pagination })` and return its result from the handler. Supply one sort column containing strings or numbers. Def9 adds the model’s string primary key as an ascending tie-breaker, fetches one extra row, and builds the next cursor. For custom data sources, `page()` from `def9/server` builds a page from rows fetched with a one-row lookahead. See the [feedback service](../../apps/sample/src/modules/feedback/server/services.ts).

The response includes `meta.pagination`.

```json
{ "pagination": { "nextCursor": "WzIsImZi…", "hasMore": true } }
```

Send `meta.pagination.nextCursor` back as the `cursor` input with the same filters. Treat the cursor as an opaque string. A final or empty page has `nextCursor: null` and `hasMore: false`.

## Health check

`GET /api/health` says whether the app can serve requests. It is public, isn't versioned, and is never cached.

| Situation | Status | Body |
| --- | --- | --- |
| Working | 200 | `data: { "status": "ok" }` |
| Running, but a database doesn't answer within 3 seconds | 503 | `error.code: "UNAVAILABLE"` |

The response never says why. The reason is in the app's log, under the response's `requestId`. Successful checks aren't logged, so a monitor's calls don't bury other requests.

Use it for uptime monitors and for load balancers that decide where to send traffic. Don't use it to decide when to restart the app: a restart doesn't fix a database outage, so every instance would restart in a loop.

A database adapter takes part by implementing `ping()`, the smallest read that reaches the database. Def9 skips a connection without one.

## Stopping the app

On `SIGTERM` or `SIGINT` the generated server entry stops accepting connections, lets requests in progress finish, closes the databases, and exits. Requests still open after 8 seconds are cut off and the app logs a warning. Change that with `fastify({ shutdownTimeoutSeconds })` or `DEF9_SHUTDOWN_TIMEOUT_SECONDS`, and keep it below the time your platform waits before it kills the process, which is 10 seconds for Docker. A custom `src/server.ts` calls `app.close()` itself.

A client has about 30 seconds to send a whole request, or it gets `408 REQUEST_TIMEOUT`. There is no limit on how long a handler runs.

## The client

Every call returns `{ data, meta }` and throws a typed `Def9Error` on failure, both through [`@def9/client`](client.md) and in process through `ctx.api()`.

```ts
const { data, meta } = await api.feedback.items.list({ limit: 20 })
if (meta.pagination.nextCursor) {
  const next = await api.feedback.items.list({ cursor: meta.pagination.nextCursor })
}

try {
  await api.feedback.submitVote({ itemId })
} catch (e) {
  if (isError(e, api.feedback.submitVote, "ALREADY_VOTED")) e.details.itemId // typed
}
```

`isError` only accepts codes the operation declares or the core reserves, so a typo is a type error. See [Failures](client.md#failures).

## Exceptions

- **Raw routes** skip the envelope. Streams, webhooks, uploads and file downloads return whatever `Response` they need.
- **MCP tools** return `data` and `meta` as structured content. Errors become tool errors carrying the same `code`, `message` and `details`.
