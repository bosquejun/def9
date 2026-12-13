# Def9 REST API standards

## Define the contract

Declare each operation in the module's `contract.ts` with Zod input and output schemas and an explicit `auth` requirement. Put server handlers under `server/`. For ordinary operations, `@def9/http` derives the route and owns the response envelope. Fastify mounts those routes.

The current slice serves public queries. These conventions also apply as resource and mutation support lands.

## Name paths and resources

- Start module routes with `/api/<module-id>`. Use lowercase words joined by single hyphens in static path segments, as in `/api/account-settings`. Keep identifier values opaque and preserve their original case.
- Name collections with plural nouns, such as `/api/feedbacks`. Address one record with its ID, such as `/api/feedbacks/{id}`. Use a singular noun to represent a singleton, such as `/api/session` for the caller's current session.
- The planned `resource()` API covers standard CRUD. Put filters and pagination on the collection URL, as in `/api/feedbacks?status=open&limit=20`.
- Use a custom operation for a read or command that has its own contract. A custom `query()` derives a `GET` route from its operation name, such as `getTop` at `/api/feedbacks/get-top`. The adapter converts operation names to lowercase hyphenated paths and rejects route collisions at startup.
- Use singular PascalCase for entity schemas, such as `Item`, and plural camelCase for collections and models in TypeScript, such as `items` or `passwordResets`. JSON fields and query parameter names follow their contract schemas.
- Set `collection: true` to serve a query at the plural root (`/api/feedbacks`) or `singleton: true` to serve it at the singular root (`/api/feedback`). Def9 derives both names from `module.id`. Set `identity.plural` or `identity.singular` to use an explicit name. Custom queries can use relative REST path overrides such as `moderation/recent` to add nested routes.

## Use HTTP methods and statuses consistently

| Operation | Method and path | Success |
| --- | --- | --- |
| List feedback | `GET /api/feedbacks` | `200` |
| Read one record | `GET /api/feedbacks/{id}` | `200` |
| Create a record | `POST /api/feedbacks` | `201` with `Location` |
| Update selected fields | `PATCH /api/feedbacks/{id}` | `200` |
| Delete a record | `DELETE /api/feedbacks/{id}` | `200` with the deleted record's ID |

Use `GET` for reads and reserve `PUT` for full replacement where the contract provides it. Unknown paths return `404`. An unsupported method on a known path returns `405` with an `Allow` header. See the [HTTP method semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-9) and [405 requirements](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.6).

## Return predictable responses

- Validate inputs before the handler runs and project results through the output schema. Keep the normal success shape `{ data, meta? }` and error shape `{ error: { code, message, details?, requestId } }`.
- Use stable uppercase error codes. Return `400` for validation failures, `401` for unauthenticated calls, `403` for authorization failures, `404` for missing resources, and `409` for conflicts. Keep internal exceptions out of the wire response and include the request ID on errors.
- Paginate collection endpoints with opaque cursors. Default to 20 results and cap `limit` at 100. Return pagination details in `meta` and compute `total` only on opt-in. See the [HTTP contract](def9/http.md).
