# HTTP layer

Def9 has its own thin HTTP layer. It decides how every operation's response looks, so modules never build responses themselves: handlers return data, and the core wraps it.

## Success

```json
{
  "data": [{ "id": "…", "title": "Dark mode" }],
  "meta": { "nextCursor": "eyJ2Ijo…", "hasMore": true }
}
```

- **`data`** is what the handler returned, serialized through the operation's `output` schema. `output` describes `data` only, never the envelope.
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

All list operations use cursor pagination. There is no offset pagination.

For keyset pagination, order by the requested sort field and use the ID as a tie-breaker. For chronological ordering, use `createdAt` and the ID.

**Input**

```ts
{ cursor?: string, limit?: number, orderBy?: 'createdAt' | ..., order?: 'asc' | 'desc' }
```

- `limit` defaults to 20, with a maximum of 100.
- `orderBy` only accepts indexed fields. Use `createdAt` for chronological results when the model has timestamps. NanoIDs can break ties and provide a stable order for models without a timestamp.

**Meta**

```json
{ "nextCursor": "eyJ2Ijo…", "hasMore": true, "total": 142 }
```

- `nextCursor` is `null` on the last page.
- `total` is only present when the operation opts in with `count: true`, because counting is slow on large tables.
- Cursors are opaque: base64 of `(sortValue, id)`. Clients must not build or parse them.

`resource()` list operations are paginated automatically. Custom queries opt in with `paginated: true`, and their handlers return rows plus the core's cursor helper.

## The client

Every call returns `{ data, meta }` and throws a typed `Def9Error` on failure. The plain client, React hooks and in-process `ctx.api()` calls all behave the same way.

```ts
const { data, meta } = await api.items.list({ limit: 20 })
const next = await api.items.list({ cursor: meta.nextCursor })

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
