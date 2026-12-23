# Def9 REST API standards

## Define the contract

Declare each operation in the module's `contract.ts` with Zod input and output schemas and an explicit `auth` requirement. Put server handlers under `server/`. For ordinary operations, `@def9/http` derives the route and owns the response envelope. Fastify mounts those routes.

The REST adapter serves public queries and mutations, including operations that declare standard CRUD paths.

## Name paths and resources

- Start module routes with `/api/v1/` followed by the module's REST segment. Use lowercase words joined by single hyphens in static path segments, as in `/api/v1/account-settings`. Keep identifier values opaque and preserve their original case.
- Name collections with plural nouns, such as `/api/v1/feedbacks`. Address one record with its ID, such as `/api/v1/feedbacks/{id}`. Use a singular noun to represent a singleton, such as `/api/v1/session` for the caller's current session.
- Put collection filters and pagination parameters on the collection URL, as in `/api/v1/feedbacks?status=open&limit=20`.
- Use a custom operation for a read or command that has its own contract. A custom `query()` derives a `GET` route from its operation name, such as `getTop` at `/api/v1/feedbacks/get-top`. The adapter converts operation names to lowercase hyphenated paths and rejects route collisions at startup.
- `mutation()` uses `POST` by default and accepts `PUT`, `PATCH`, and `DELETE` when the operation calls for those methods. Send mutation inputs as JSON request bodies. Custom mutations return `200` with the standard success envelope.
- Use singular PascalCase and module context for exported entity schemas, such as `FeedbackItem`, and plural camelCase for collections and models in TypeScript, such as `items` or `passwordResets`. JSON fields and query parameter names follow their contract schemas.
- Set `api.baseSegment` in `defineContract()` to choose the REST base for the module. For example, `api: { baseSegment: "auth" }` gives `/api/v1/auth`. If omitted, Def9 uses `naming.plural` or the pluralized module ID. In a contract from `combineContracts()`, a feature can set its own segment, as auth does for `/api/v1/users`. This override applies to every installation of the contract and leaves model names to the contract's `naming`.

## Declare CRUD paths

Set `path` on the operation in the module contract. The path starts with a slash and is relative to the module’s REST base URL. The operation key still names the handler.

```ts
listTopFeedbacks: query({ path: "/", auth: "public", input: ListInput, output: FeedbackItem.array() }),
getFeedback: query({ path: "/{id}", auth: "public", input: z.object({ id: z.string().min(1) }), output: FeedbackItem, errors: ["FEEDBACK_NOT_FOUND"] }),
```

Use `/` for the collection, `/{id}` for an item, or a static path such as `/reports/summary`, which may end in `/{id}`. Omit `path` to derive it from the operation name. OpenAPI uses the same brace syntax for path variables.

For standard CRUD over one entity, declare a [`resource()`](def9/contract.md#resources) and Def9 generates the operations, routes, and handlers. Its records live under the resource's own segment, such as `/api/v1/feedbacks/items/{id}`, unless it sets `path: "/"`.

For hand-written operations, use queries for `list` and `get`, and mutations with the corresponding HTTP methods for `create`, `update`, and `delete`. Item operations declare `id` in their Zod input object. The URL supplies that value. Declare a missing-record code such as `FEEDBACK_NOT_FOUND` with `kind: "not_found"` in the module contract and list it in the item operation’s `errors`. The feedback lookup accepts the URL segment as a string and raises that code when the ID format is unrecognized or the record is absent. The REST adapter maps its kind to 404. Success `data` is always an object, or an array of objects for a list, never `null` or a scalar. Contracts enforce this: an operation `output` must be a Zod object or an array of Zod objects. An operation with nothing else to report uses `successOutput` from `@def9/core` and returns `{ success: true }`. An absent optional value is a field inside the object, such as `{ record: null }`. Create operations return data with a string `id` used to build the `Location` header. Delete operations return the deleted record ID.

## Use HTTP methods and statuses consistently

| Operation              | Method and path                 | Success                            |
| ---------------------- | ------------------------------- | ---------------------------------- |
| List feedback          | `GET /api/v1/feedbacks`         | `200`                              |
| Read one record        | `GET /api/v1/feedbacks/{id}`    | `200`                              |
| Create a record        | `POST /api/v1/feedbacks`        | `201` with `Location`              |
| Update selected fields | `PATCH /api/v1/feedbacks/{id}`  | `200`                              |
| Delete a record        | `DELETE /api/v1/feedbacks/{id}` | `200` with the deleted record's ID |

A `POST` answers `201` on the root of a REST base and on a path that lists a `resource()`, so its handler returns the new record with its `id`.

Use `GET` for reads and reserve `PUT` for full replacement where the contract provides it. Unknown paths return `404`. An unsupported method on a known path returns `405` with an `Allow` header. See the [HTTP method semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-9) and [405 requirements](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.6).

## Return predictable responses

- Validate inputs before the handler runs and project results through the output schema. Always return `{ data, error, meta }`. Success sets `error` to `null`, and failure sets `data` and `meta` to `null`. An error has `code`, `message`, `details`, and `requestId`. Use `null` for absent details or metadata.
- Answer an unexpected server error with `500 INTERNAL` and a generic message, never the error itself. The REST adapter reports the original error with the response's `requestId`, module, operation, method, and path through the app logger. `createRestAdapter(runner, { onError })` and `fastify({ onError })` accept a custom reporter.
- Use stable uppercase error codes. Return `400` for validation failures, `401` for unauthenticated calls, `403` for authorization failures, `404` for missing resources, `409` for conflicts, `422` for a reference to a record that doesn’t exist, `413` for a body over 1 MiB, and `414` for an ID too long to be one. Refuse JSON nested over 100 levels with `INVALID_JSON`. Keep internal exceptions out of the wire response and send the request ID in `x-request-id` on every response. Check access before input. Requests that match no operation use the same envelope, with `NOT_FOUND`, `INVALID_URL`, `INVALID_REQUEST` or `HOST_NOT_ALLOWED`. Writes from another origin get [`ORIGIN_NOT_ALLOWED`](def9/security.md#origins).
- Declare `idempotent: true` on a mutation that is costly to run twice, such as an order or a payment, so a caller can repeat it with the same `Idempotency-Key`. Leave it off when the answer holds a secret that is shown once, because the answer is stored. See [Repeated requests](def9/http.md#repeated-requests).
- Paginate collection endpoints with opaque cursors. Default to 20 results and cap `limit` at 100. Return pagination details in `meta.pagination` and compute `total` only on opt-in. See the [HTTP contract](def9/http.md).
