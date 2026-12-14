# HTTP layer

Def9 has its own thin HTTP layer. It decides how every operation's response looks, so modules never build responses themselves: handlers return data, and the core wraps it.

## Success

```json
{
  "data": [{ "id": "…", "title": "Dark mode" }],
  "meta": { "pagination": { "nextCursor": "WzIsImZi…", "hasMore": true } }
}
```

- **`data`** contains the handler result validated by the operation's `output` schema. For a paginated result, the schema validates the page's items.
- **`meta`** belongs to the core. It's present only when there's something to put in it: pagination today, possibly more later. Modules can't add their own keys.

## Errors

```json
{
  "error": {
    "code": "ALREADY_VOTED",
    "message": "You already voted on this item",
    "details": { "itemId": "…" },
    "requestId": "req_01J…"
  }
}
```

- **Real HTTP status codes.** Never a 200 with an error inside, so caches, proxies and logs stay correct.
- **`code`** is stable and machine-readable. **`message`** is for people and may change.
- **`details`** is typed per code.
- **`requestId`** is also sent as a response header, so support requests can quote it.

### Module errors

Modules declare their errors in the contract, with a status and a `details` schema:

```ts
defineContract({
  errors: {
    ALREADY_VOTED: error({
      status: 409,
      message: 'You already voted on this item',
      details: z.object({ itemId: z.string() }),
    }),
  },
  operations: {
    submitVote: mutation({ /* ... */, errors: ['ALREADY_VOTED'] }),
  },
})
```

Each operation lists the errors it can return, which types the client and documents the agent tool. Handlers raise them with `throw ctx.error('ALREADY_VOTED', { itemId })`, and `details` is validated against its schema.

### Core errors

These codes are reserved. Module error codes can't reuse them.

| Code | Status | When |
| --- | --- | --- |
| `VALIDATION_FAILED` | 400 | Input failed the contract's schema. `details.issues` lists each Zod issue with its path. |
| `UNAUTHENTICATED` | 401 | The operation needs a user and there isn't one |
| `FORBIDDEN` | 403 | The `auth` level or a `can` policy denied the call |
| `NOT_FOUND` | 404 | Unknown operation, or a `get` with no matching record |
| `METHOD_NOT_ALLOWED` | 405 | The path exists, but the HTTP method is unsupported. `Allow` lists supported methods. |
| `RATE_LIMITED` | 429 | Too many requests. A `Retry-After` header is set. |
| `EXTENSION_FAILED` | 500 | A binding threw. `details` names the extension point and link. |
| `INTERNAL` | 500 | Anything unexpected. No stack trace or internal message in production. |

An error thrown that isn't declared becomes `INTERNAL`, and the original is logged with the `requestId`.

## Pagination

Set `paginate: true` on a query with an array output. Def9 accepts `cursor` and `limit` as flat query parameters. Handlers receive their parsed values as `input.pagination.cursor` and `input.pagination.limit`. Other input fields retain their declared shape. The first page omits `cursor`. The page size defaults to 20 and accepts integers from 1 through 100.

Pass `input.pagination` to `model().findMany({ select, orderBy, pagination })` and return its result from the handler. Supply one sort column containing strings or numbers. Def9 adds the model’s string primary key as an ascending tie-breaker, fetches one extra row, and builds the next cursor. For custom data sources, `page()` from `def9/server` builds a page from rows fetched with a one-row lookahead. See the [feedback service](../../apps/sample/src/modules/feedback/server/services.ts).

The response includes `meta.pagination`.

```json
{ "pagination": { "nextCursor": "WzIsImZi…", "hasMore": true } }
```

Send `meta.pagination.nextCursor` back as the `cursor` input with the same filters. Treat the cursor as an opaque string. A final or empty page has `nextCursor: null` and `hasMore: false`.

## The client

Every call returns `{ data, meta }` and throws a typed `Def9Error` on failure. The plain client, React hooks and in-process `ctx.api()` calls all behave the same way.

```ts
const { data, meta } = await api.items.list({ limit: 20 })
if (meta.pagination.nextCursor) {
  const next = await api.items.list({ cursor: meta.pagination.nextCursor })
}

const q = api.items.list.useQuery({ limit: 20 })   // q.data, q.meta
api.items.list.useInfiniteQuery({ limit: 20 })      // pages follow nextCursor

try {
  await api.submitVote({ itemId })
} catch (e) {
  if (isError(e, 'ALREADY_VOTED')) e.details.itemId   // typed
}
```

`isError` only accepts codes the operation declares or the core reserves, so a typo is a type error.

## Exceptions

- **Raw routes** skip the envelope. Streams, webhooks, uploads and file downloads return whatever `Response` they need.
- **MCP tools** return `data` and `meta` as structured content. Errors become tool errors carrying the same `code`, `message` and `details`.
