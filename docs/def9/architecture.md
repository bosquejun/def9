# Architecture

## One pattern for every definition

Every definition takes the module as its first argument and an options object as its second: `define*(module, { ... })`. The module supplies context and types, so nothing else has to be passed or annotated.

```ts
import { def9 } from 'def9'

export const feedback = def9.module({ id: 'feedback', contract })
export const items    = def9.model(feedback, { name: 'items', schema: Item })
export const svc      = def9.service(feedback, { setup })
export const handlers = def9.handlers(feedback, { getTop: ({ input, use }) => ... })
export const latest   = def9.widget(feedback, { title: 'Latest feedback', component })
```

Named exports (`defineModule`, `defineModel`, ...) stay available for people who prefer them and for better tree-shaking.

- **The module is the root of the type graph.** The browser-safe `index.ts` default-exports `defineModule({ id, contract })`. Models and adapters use the contract's optional `identity.singular` and `identity.plural` names. Entity-backed models inherit their ID prefix from `defineEntity()`.
- **Dependents link by import.** Models, services and widgets import the module. At runtime they reach each other through a typed `use()`.
- **`use()`** accepts service definitions from the same module. It creates a service on first use, caches it for the declared lifetime, and detects circular dependencies.

## Module layout

```
feedback/
  contract.ts      schemas, config shape, operations, errors, extension points; imports only Zod and the SDK
  index.ts         default module definition with ID and contract
  server/          handlers.ts default-exports defineHandlers; models and services
  client/          pages, nav, widgets (optional)
```

Each package exports `./contract`, `./server` and `./client` as separate subpaths. The server entry never imports `client/`.

## The request pipeline

Every operation call runs the same steps, whether it arrives over HTTP, from an agent, or in-process through `ctx.api()`:

1. **Resolve the caller.** For HTTP, the configured auth provider resolves the user from the request credentials. In-process callers can supply a user already resolved by trusted server code.
2. **Validate input** against the operation's Zod schema.
3. **Check the `auth` level** (`public`, `user` or `{ permission }`). Nothing skips this step: not a role, not the system actor.
4. **Apply the ownership policy**: a resource's `scope` filters the query and its `can` rules decide per row. Custom operations check ownership in their service. See [security.md](security.md#ownership-policies).
5. **Run the handler.**
6. **Serialize the output** through the `output` schema, dropping undeclared fields.

In-process calls skip only what belongs to HTTP: routing, rate limits and body size caps.

## The auth provider

The app sets its `AuthProvider` through `defineConfig({ auth, … })`. HTTP passes the authorization and cookie headers as credential strings. The provider resolves a user with a string ID or returns `null`. For permission-protected operations, the runner calls `hasPermission(user, name)` with a qualified name such as `feedback:items.read`.

Public handlers receive `user: AuthUser | null`. Handlers with `auth: 'user'` or `auth: { permission }` receive an authenticated `AuthUser`. For server code that has already resolved a user, `app.modules` exposes operation runners that accept `invoke(name, input, { user })` and enforce the same permission check.

The core declares permissions and checks them. The auth module will own sign-in, sessions, and grants.

## Startup checks

The core refuses to start when:

- a contract operation has no handler, or more than one
- an operation has no `auth` or has no output schema after query defaults are applied
- any operation needs `user` or a permission and no auth provider is installed
- a link points at a module that isn't installed, or at a model without `get` and `getMany`
- an extension point has more than one binding
- an applied migration is missing or the migration history is out of order
- a module's supported core version range (`peerDependencies`) doesn't match

## Framework-agnostic core

Module operations run in the core without an HTTP request. The app config selects the framework, shared database provider, and installed modules. Start the app from its root. `createApp(config).start()` applies numbered files in `migrations/` to the database, then loads the default handler export from `dist/modules/<module-id>/server/handlers.js` for each local module. Explicit handler registrations are available for modules with a different layout.

After TypeScript compilation, `def9 generate-server` writes the default `createApp(config)` entry to `dist/server.js` when `src/server.ts` is absent. An app with a custom `src/server.ts` uses its compiled entry at the same location.

```mermaid
flowchart TB
  M["Your modules: contract · models · services · handlers · optional pages + widgets"] --> C["Core: define* · use() · pipeline · links · startup checks"]
  A["App: config · links · bindings"] --> C
  C --> S["Server adapters: Fetch (Hono, Bun, Workers) · Fastify · MCP · Express, Next.js (later)"]
  C --> D["Database adapters: SQLite (default) · Postgres, via Kysely"]
  C --> R["Client: plain TypeScript client · React hooks · Vite + TanStack Router integration"]
```

The Fastify provider lives in `packages/frameworks/fastify`. It uses `@def9/http` to derive REST routes and translate operations into HTTP responses. `app.close()` closes the framework before the database. An app can omit its framework and invoke its operations in process.

## Headless mode

UI is optional at every level.

```ts
defineConfig({
  ui: true,                                          // app-wide default
  modules: [auth, { module: billing, ui: false }],   // this module: API only
})
```

```
def9 dev --headless     # overrides ui for this run
def9 build --headless   # server bundle only
```

- "Off" means no pages, nav or widgets. The API, typed client and agent tools stay.
- React is an optional peer dependency, so a headless install doesn't download it.
- Builds produce a server bundle always and a client bundle only when UI is on.
- Link widgets are dropped when either side has no UI.
- `def9 check` warns when a layout slot expects a widget from a module with UI turned off.
