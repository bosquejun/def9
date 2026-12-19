# Contract

The contract is the single source of truth: it describes what each operation does, and the core derives the HTTP routes, validation, typed client, hooks and agent tools from it. The contract layer is Def9's own, not built on another RPC library.

The contract is the source of truth for the whole module, not only its API.

The Def9 build uses Zod `.describe()` metadata to generate the TypeScript hover descriptions for contract, query, and mutation options.

**The contract describes the module; the app configures it.** The contract holds everything that's the same in every app that installs the module. It never holds anything an app or environment decides.

| In the contract (fixed by the module author) | Outside it (decided per app) |
| --- | --- |
| Schemas, error codes and statuses | Config values and secrets |
| `auth: 'public'`, `auth: permissions.export` | Who holds which permission (grants) |
| Operation names, labels, descriptions, `invalidates` | The module `id` |

The contract has these parts:

| Part | What it declares |
| --- | --- |
| `entity` | Optional primary public record schema from `defineEntity()`. Queries and the default storage model can derive their schemas from it. |
| `config` | The shape of the module's config. Values come from the app. |
| `permissions` | Validated permission declarations that operations can require. See [Permissions](#permissions). |
| `api.baseSegment` | Optional REST base segment shared by every operation and installation of the contract |
| `naming` | Optional defaults for collection, table, and singular resource names |
| `operations` | Every query, mutation and resource |
| `errors` | Module-specific errors with a kind, default public message, and optional details schema. See [http.md](http.md). |
| `extensionPoints` | The shape of each gap the app can fill. Defaults live on the server. |
| `events` | Events from `event()` that the module's services emit. The app reacts to them with listeners. See [composition.md](composition.md#events-and-listeners). |

The module's `id` identifies a mounted instance and goes in `defineModule()`. Declare shared naming defaults in `defineContract({ naming, operations })`. The `singular` value sets the singular resource name, and `plural` sets the collection and table name.

The feedback sample sets `idPrefix` on `defineEntity()`. The same entity validates public IDs and provides the derived model with its ID schema and optional prefix. [Feedback contract](../../apps/sample/src/modules/feedback/contract.ts) · [Module entry](../../apps/sample/src/modules/feedback/index.ts)

Use `api.baseSegment` in `defineContract()` to override the REST base for all operations. When it is omitted, the REST adapter uses `naming.plural` or the pluralized module ID. Model table and key names follow the contract's `naming`.

```ts
export const Item = defineEntity({
  schema: {
    title: z.string(),
    status: z.enum(['open', 'planned', 'done']),
    votes: z.number().int().default(0),
  },
})
export const VoteInput = z.object({ itemId: z.string() })
export const Vote = z.object({ itemId: z.string(), votes: z.number().int() })

export const permissions = definePermissions({
  export: { description: 'Export all feedback as CSV' },
  items: {
    ...crud('feedback items'),
    moderate: { label: 'Moderate', description: 'Hide, merge or delete feedback items' },
  },
})

export const contract = defineContract({
  entity: Item,
  config: z.object({
    maxVotesPerUser: z.number().int().default(10),
    slackWebhook: z.string().meta({ secret: true }).nullable(),
  }),
  permissions,
  operations: {
    hideItem: mutation({
      auth: permissions.items.moderate,
      input: z.object({ itemId: z.string() }),
      output: Item,
    }),
    items: resource(Item, {
      auth: permissions.items,
      readOnly: ['votes'],
      operations: ['list', 'get', 'getMany', 'create', 'update'],
    }),
    getTop: query({
      auth: 'public',
      label: 'List Top Feedback',
      description: 'Most-voted open feedback items',
      paginate: true,
    }),
    submitVote: mutation({
      // No auth: the operation requires an authenticated caller.
      input: VoteInput,
      output: Vote,
      errors: ['ALREADY_VOTED'],
      invalidates: ['getTop'],
    }),
  },
  errors: {
    ALREADY_VOTED: error({ kind: 'conflict', message: 'You already voted on this item.', details: z.object({ itemId: z.string() }) }),
  },
})
```

```ts
// index.ts: browser-safe module entry
export default defineModule({ id: 'feedback', contract })
```

| Declared as | HTTP method | Input sent as | [Query options](client.md#tanstack-query) |
| --- | --- | --- | --- |
| `query` | GET | [query string](http.md#query-inputs) | `queryOptions()` |
| `mutation` | POST, or an optional `method` override | body | `mutationOptions()` |
| `resource` | GET, POST, PATCH, DELETE by convention | derived per operation | both |

## Rules

- `rateLimit: { max, window, by }` limits how often one caller can call an operation. See [Rate limits](security.md#rate-limits).
- **Operations are nested under `operations`**, so contract-level keys like `errors` or `config` never collide with operation names.
- **Paths** use the REST base and the operation path. The sample declares `path: "/"` on `listTopFeedbacks` and `path: "/{id}"` on `getFeedback` in the module contract. See the [REST API standards](../api-standards.md) for resource routes and naming.
- **Pagination** uses `paginate: true` on an array query. Def9 accepts `limit` and `cursor` as flat query parameters and groups their parsed values under `input.pagination` for the handler. An optional Zod object can declare other inputs such as filters. See [cursor pagination](http.md#pagination).
- **Resources** generate `list`, `get`, `getMany`, `create`, `update` and `remove` over one entity. See [Resources](#resources).
- **Resources** can name their owner column with `ownedBy`, which the core fills on `create` and protects with the resource's policy. See [security.md](security.md#ownership-policies).
- **Naming, enforced by lint:** query names start with `get`, `list`, `search` or `count`. Mutation names are domain verbs such as `submitVote` or `syncRepos`, never HTTP verbs. The core never renames anything.
- **Expected operation errors** go in the operation’s `errors` list. Use built-in codes such as `NOT_FOUND` or declare module-specific codes under `defineContract({ errors })`. See [HTTP errors](http.md#errors).
- **Every operation declares `auth`.** Mutations declare `output`. A query can omit `output` when its contract declares an entity. Def9 uses that entity for an ordinary query and `entity.array()` for a paginated query. An explicit `output` always takes precedence. See [security.md](security.md).
- **Contract files** may import only Zod and the SDK. They ship to the browser, so lint and the Vite plugin enforce this. Server code imports the contract, never the other way round.
- **Server-only fields** (password hashes, provider secrets) never go in the contract. Models add them with `.extend()`. See [data-layer.md](data-layer.md#server-only-fields).
- **Config is shape only.** Values come from the app's config, and fields marked `secret` are hidden in logs and `describe`. The Vite plugin strips `config` from client builds so secret field names never ship.
- **Large contracts** can be split into a `contract/` folder whose `index.ts` exports the whole contract. It's still one contract.

## Resources

`resource(entity, options)` declares the standard operations over an entity from `defineEntity()`. A contract can hold several, each with its own entity. Callers reach them by group: `app.api(feedback).as(user).items.create({ title })`.

| Option | Default | Meaning |
| --- | --- | --- |
| `operations` | all six | Which operations to generate |
| `auth` | `'authenticated'` | One access level for every operation. A permission group gives each operation its own permission. |
| `rateLimit` | none | Limit for each generated operation, counted separately. `false` skips the app's default. See [Rate limits](security.md#rate-limits). |
| `readOnly` | none | Entity fields callers can't set. `id`, `createdAt`, `updatedAt` and the owner field always are. |
| `ownedBy` | none | Entity field that `create` fills with the caller's user ID |
| `path` | the hyphenated name | Collection path under the module base. `'/'` serves the resource at the base itself. |

| Operation | Route | Input | Output |
| --- | --- | --- | --- |
| `list` | `GET /items` | `limit`, `cursor` | A page of records, newest first |
| `get` | `GET /items/{id}` | `id` | The record |
| `getMany` | `GET /items/get-many?ids=a,b` | `ids`, at most 100 | The records found, in the order requested. Missing ones are left out. |
| `create` | `POST /items` | The writable fields | The record |
| `update` | `PATCH /items/{id}` | `id` and any writable fields | The record |
| `remove` | `DELETE /items/{id}` | `id` | `{ id }` |

- **Inputs are strict.** Sending a read-only or unknown field fails validation instead of being ignored.
- **Updates change only the fields sent.** An entity field's default applies on `create` and never on `update`.
- **A read-only field needs a default** when the resource generates `create`, because no caller can supply it.
- **A missing record** is `NOT_FOUND`, and so is an ID in the wrong format.
- **A repeated unique value** is `409 ALREADY_EXISTS`, with the fields in `details.fields`. Server-only columns are left out of it.
- **A foreign key to a missing record** is `422 INVALID_REFERENCE`, and removing a record that others still refer to is `409 IN_USE`. The [model's keys](data-layer.md#keys-and-indexes) decide both.
- **A foreign key only checks that the record exists**, not that the caller may see it. Where that matters, write your own handler and check it in a service.
- `list` has no filters yet. Declare a paginated `query()` for a filtered or differently sorted list.

Each resource needs its model registered in `defineHandlers()`, and takes an optional [ownership policy](security.md#resource-operations). Def9 generates the handlers.

```ts
export default defineHandlers(feedback, {
  items: { model: itemsModel, policy: itemPolicy },
  getTop: ({ input, use }) => use(itemsService).top(input),
})
```

The model must belong to the module, use `id` as its primary key, and have a column for every entity field. Server-only columns are never read by generated operations, and need a default if the resource creates records.

## Combining contracts

A small module keeps one `defineContract()`. A larger one can give each feature its own contract and join them with `combineContracts()`:

```ts
// contract/api-keys.ts
export const apiKeys = defineContract({
  errors: {
    API_KEY_NOT_FOUND: error({ kind: 'not_found', message: 'No API key with this ID.' }),
    USER_NOT_FOUND: sharedErrors.USER_NOT_FOUND,
  },
  operations: { revokeApiKey: mutation({ /* ... */ }) },
})

// contract.ts
export const contract = combineContracts({
  api: { baseSegment: 'auth' },
  entity: User,
  contracts: { sessions, apiKeys, users, roles },
})
```

- **The key names the feature.** The API reference lists the operations under it, inside the module's group.
- **Each feature is checked on its own.** It declares every error and permission its operations use, so a mistake is reported in the feature's file. Its `entity` is the default output of its own queries.
- **Operation names are unique** across the features. A repeated one fails type-checking and throws.
- **Errors and permissions can repeat** when the definitions match, and throw when they differ. Keep errors that several features return in one file, such as `contract/errors.ts`, so the features don't import each other.
- **A feature can set its own `api.baseSegment`** to serve its operations beside the module's base. The auth module signs in under `/api/v1/auth` and manages users under `/api/v1/users`. Two modules can't serve the same base, so the app fails at startup if they do.
- **`naming` goes in `combineContracts()` only**, since it describes the whole module. So does the `entity` behind the module's default model.
- **The result is an ordinary contract** for `defineModule()`, handlers and adapters.

See the [auth contract](../../packages/modules/auth/src/contract.ts).

## Permissions

There's one place to declare permissions and one way to reference them. Full names are always `module:group.permission` or `module:permission`.

### Declaring

Each module declares its own with `definePermissions` in `contract.ts`, then passes them to the contract:

```ts
export const permissions = definePermissions({
  export: { description: 'Export all feedback as CSV' },
  items: {
    ...crud('feedback items'),
    moderate: { label: 'Moderate', description: 'Hide, merge or delete feedback items' },
  },
  comments: {
    moderate: { description: 'Hide or delete comments' },
  },
})

export const contract = defineContract({ permissions, /* ... */ })
```

```
feedback:export
feedback:items.list   feedback:items.get   feedback:items.create   feedback:items.update   feedback:items.remove
feedback:items.moderate
feedback:comments.moderate
```

- **A permission** has a required `description` and an optional `label`.
- **A group** is an object whose values are permissions. Its key becomes the dot in the name and the heading in the admin role screen ("Items").
- **One level of grouping at most:** module → group → permission. Groups can't contain groups.
- **Keys are camelCase** with no dots or colons. Def9 validates keys and descriptions when it builds the contract.
- **`crud(noun)`** returns the five standard permissions (`list`, `get`, `create`, `update`, `remove`) with labels and descriptions built from the noun ("Create feedback items"). Spread it into a group, add to it, or leave keys out with normal JavaScript.
- **`definePermissions` returns the permissions themselves**, each with its `name`, `description` and `label`. `permissions.items.moderate` has the name `items.moderate`. The contract accepts only permissions made this way.
- **The module prefix comes from `defineModule`.** Inside the module you use `permissions.items.moderate`; everywhere else (roles, tokens, app config) the full name is `feedback:items.moderate`.

### Referencing

An operation's `auth` takes the permission itself, not its name. Policies do the same with `can(permissions.items.moderate)`:

```ts
exportCsv: query({ auth: permissions.export, /* ... */ })
hideItem: mutation({ auth: permissions.items.moderate, /* ... */ })
items: resource(Item, { auth: permissions.items })
```

- **References are values**, so they autocomplete, a typo fails type-checking, and renaming or finding usages works in the editor. `defineContract` also refuses a permission that this contract doesn't declare, such as another module's.
- **A resource can take a whole group**, and each operation then requires the permission with its name: `create` requires `permissions.items.create`, and so on. `getMany` uses `get`. A group without a permission for one of the generated operations fails type-checking and throws. A resource can also take a single permission for all of its operations.
- **Without `auth`**, an operation requires a signed-in caller and no permission.

### Grants go through roles

The auth module grants permissions through roles only. There are no per-user grants: to give one user an extra permission, give them a role.

```
roles:            id, name               ('system_admin' is built in, with seeded grants)
role_permissions: roleId, permission     ('feedback:items.moderate')
user_roles:       userId, roleId
```

`hasPermission` looks up the grants of the user's roles on each check. See [Roles and permissions](auth.md#roles-and-permissions).

Two things are deliberately not permissions: "only their own items" is a `can` policy on the server, and limits like "3 projects on the free plan" belong to billing, later.

### Who does what

- **The core** owns every contract builder and option, `definePermissions` and `crud()` included. It derives full names, type-checks references and checks permissions on every call. No module can add options to `resource()`, `query()` or `mutation()`.
- **The auth module** stores roles and grants (its built-in `system_admin` role gets every new permission seeded as a normal grant), lists every permission from every installed contract in its role screen, and answers `AuthProvider.hasPermission`.
- **With no auth module installed,** any operation that requires a permission stops the app at startup. Permissions never pass silently.

Status: accepted for now, to revisit once real modules use it.

## Handlers

Handlers are keyed by contract operations and may be split across files. The core checks that each operation is covered exactly once.

```ts
export const itemHandlers = defineHandlers(feedback, {
  getTop: ({ input, use }) => use(itemsService).top(input),
})
```

Handlers are thin: they call services and return data. They never see HTTP objects or build responses; services can call the typed `appError(code, message, details)` helper from service setup. Handlers can raise or translate errors with `throw ctx.error(code, details)`. The REST adapter maps the declared kind to a status and wraps the result. See [http.md](http.md).

## Raw routes

For streaming, webhooks and uploads, use `defineRawRoute(module, { method, path, handle: (request: Request) => Response })`. Raw routes are mounted under the module's `/api/v1/<id>` prefix and still pass through the core's auth step.
