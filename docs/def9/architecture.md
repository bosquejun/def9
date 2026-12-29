# Architecture

## One pattern for every definition

Every definition takes the module as its first argument and an options object as its second: `define*(module, { ... })`. The module supplies context and types, so nothing else has to be passed or annotated.

```ts
import { def9 } from '@def9/core'

export const feedback = def9.module({ id: 'feedback', contract })
export const items    = def9.model(feedback, { name: 'items', schema: Item })
export const svc      = def9.service(feedback, { setup })
export const handlers = def9.handlers(feedback, { getTop: ({ input, use }) => ... })
```

Named exports (`defineModule`, `defineModel`, ...) stay available for people who prefer them and for better tree-shaking.

- **The module is the root of the type graph.** The browser-safe `index.ts` default-exports `defineModule({ id, contract })`. Models and adapters use the contract's optional `naming.singular` and `naming.plural` names. Entity-backed models inherit their ID prefix from `defineEntity()`.
- **Dependents link by import.** Models and services import the module. At runtime they reach each other through a typed `use()`.
- **`use()`** accepts service definitions from the same module. It creates a service on first use, caches it for the declared lifetime, and detects circular dependencies.

## Module layout

```
feedback/
  contract.ts      schemas, config shape, operations, errors, gaps; imports only Zod and the SDK
  index.ts         default module definition with ID and contract
  server/          handlers.ts default-exports defineHandlers; models and services
  admin/           index.ts default-exports defineAdmin; pages and widgets (optional)
  client/          browser helpers for any framework (optional)
```

Each package exports `./contract`, `./server` and `./client` as separate subpaths. The server entry never imports `client/` or `admin/`. The root `index.ts` default-exports `defineModule({ id, contract, server: () => import('./server/handlers.ts') })`. The lazy `server` loader means the module an app lists in its config brings its handlers along, with no extra wiring. Because the root points at server code, client code imports `./contract` instead.

`defineModule()` returns a callable module. Apps install it by calling it: `modules: [feedback(), auth()]`. A module that takes options declares them as a Zod schema in `options`. The call validates them and applies their defaults, and services read the parsed values as `options` in their setup context. A module listed without a call, `modules: [feedback]`, is installed with its default options, and config validation fails if its options have required fields. A module without an `options` schema rejects any options passed to it.

## The request pipeline

Every operation call runs the same steps, whether it arrives over HTTP, from an agent, or in-process through `ctx.api()`:

1. **Resolve the caller.** For HTTP, the configured auth provider resolves the user from the request credentials. In-process calls name their actor with `app.api(module).as(user)`, `.asSystem(reason)` or `.asPublic()`, or inherit it through `ctx.api()`.
2. **Validate input** against the operation's Zod schema.
3. **Check the `auth` level** (`public`, `authenticated` or a declared permission). Nothing skips this step: not a role, not the system actor.
4. **Run the additions** that [extensions](composition.md#extensions) put before the operation. Each one can refuse the call.
5. **Apply the ownership policy**: a resource's `scope` filters the query and its `can` rules decide per row. Custom operations check ownership in their service. See [security.md](security.md#ownership-policies).
6. **Run the handler.**
7. **Serialize the output** through the `output` schema, dropping undeclared fields.

In-process calls skip only what belongs to HTTP: routing, rate limits and body size caps.

## The auth provider

An installed module supplies the app's `AuthProvider`, such as `modules: [auth()]` from `@def9/auth`. A module does this with a lazy `authProvider: () => import("./server/provider.ts")` loader in `defineModule()`. That file default-exports `defineAuthProvider(module, ({ options, use }) => provider)` from `@def9/core/server`. Def9 calls it at startup, after migrations, with the module's parsed options, its module-lifetime services and the `permissions` every installed module declares, so the provider can read the module's own tables. A custom provider can be attached to any module with `defineServerModule(module, { auth })`. At most one module may supply one. HTTP passes the authorization and cookie headers as credential strings. The provider resolves a user with a string ID or returns `null`. For permission-protected operations, the runner calls `hasPermission(user, name)` with a qualified name such as `feedback:items.read`.

Handlers also receive `ip` and `userAgent` from the request when the host passes them: the REST adapter reads the connection's address and the `User-Agent` header, cut to 512 characters. Both are `undefined` for in-process calls. Public handlers receive `authUser: AuthUser | null`. Every other handler, whether its operation omits `auth`, sets `auth: 'authenticated'` or requires a permission, receives an authenticated `AuthUser`. Server code that has already resolved a user calls operations with [`app.api(module).as(user)`](composition.md#app-level-calls), which enforces the same permission check. Transport adapters use the untyped runners in `app.modules`.

The core declares permissions and checks them. The auth module owns sign-in, sessions and API keys, and will own grants.

## Module migrations

A module that owns tables ships its migrations with a lazy loader, `migrations: () => import("./server/migrations.ts")`. That file default-exports a record from migration names such as `0001_init` to Kysely migrations. Def9 applies each module's migrations in config order, with an extension's after those of the modules it adds to. The app's own `migrations/` folder comes last, so app migrations can reference module tables. Each module's history lives in its own ledger table, `def9_module_<id>_migrations`, so module and app migrations never interleave. A module with migrations needs a migration-capable database. Development applies them at startup, and production with [`def9 migrate`](data-layer.md#applying-migrations).

## Startup checks

The core refuses to start when:

- a contract operation has no handler, or more than one
- an operation has no output schema after query defaults are applied
- any operation that isn't `auth: 'public'` runs without an auth provider (operations default to `'authenticated'`)
- a module's `server` loader fails, or returns handlers for a different module instance
- a link points at a module that isn't installed, or at a model without `get` and `getMany`
- a gap has more than one binding, or neither a binding nor a default
- a binding fills a gap in a module that isn't installed
- a module that another one adds to or needs isn't installed, or is there as another copy
- an addition goes before an operation that its module doesn't have, or has no code
- a migration is pending in production, unless the app applies them at startup
- an applied migration is missing or the migration history is out of order
- a module's supported core version range (`peerDependencies`) doesn't match

## Framework-agnostic core

Module operations run in the core without an HTTP request. The app config selects the framework, shared database provider, and installed modules. Start the app from its root. `createApp(config).start()` applies numbered files in `migrations/` to the database, then loads the default handler export from `dist/modules/<module-id>/server/handlers.js` for each local module. A module that sets `server` loads its handlers through that loader instead, which is how installed module packages bring theirs. Explicit handler registrations are available for modules with a different layout.

`def9 develop` and `def9 build` run the app's `build:source` script and prepare the server entry after compilation. Def9 writes the default `createApp(config)` entry to `dist/server.js` when `src/server.ts` is absent. An app with a custom `src/server.ts` uses its compiled entry at the same location.

```mermaid
flowchart TB
  M["Your modules: contract · models · services · handlers · optional pages + widgets"] --> C["Core: define* · use() · pipeline · links · startup checks"]
  A["App: config · links · bindings"] --> C
  C --> S["Server adapters: Fetch (Hono, Bun, Workers) · Fastify · Next.js (in progress) · MCP · Express (later)"]
  C --> D["Database adapters: SQLite (default) · Postgres, via Kysely"]
  C --> R["Client: plain TypeScript client · TanStack Query options · Vite + TanStack Router integration"]
```

The Fastify provider lives in `packages/frameworks/fastify`. It uses `@def9/http` to derive REST routes and translate operations into HTTP responses. `app.close()` closes the framework before the database. An app can omit its framework and invoke its operations in process. Next.js starts Def9 instead of the other way round. See [the Next.js spec](../specs/nextjs.md).

## Logging

Def9 writes to the console by default. Use `app.logger` in server code and the `logger` from the context in app setup, module setup, auth provider factories, handlers, and services. Log methods take a message and optional structured fields, such as `logger.info("Report generated", { reportId })`. Use `logger.child({ jobId })` to attach fields to multiple messages.

Module loggers include `moduleId`. Handlers and context-lifetime services also include `operation` and, for REST calls, `requestId`. The REST adapter logs each completed dispatch at `info` with the method, pathname, status, elapsed time, and request ID. REST error responses carry that same ID. Shared module-lifetime services carry module fields because multiple operations can use the same instance.

Set `logger` in `defineConfig` to use your own destination. For Pino, use `pinoLogger` from `@def9/core/adapters`.

```ts
import { defineConfig } from "@def9/core"
import { pinoLogger } from "@def9/core/adapters"
import pino from "pino"

export default defineConfig({
  logger: pinoLogger(pino({ level: "info" })),
  modules: [/* installed modules */],
})
```

Other destinations can use `defineLogger({ write(record) { /* send the record */ } })` from `@def9/core`. The synchronous writer receives `level`, `message`, and `fields`. Framework adapters receive the app logger in their `create({ logger })` context. The built-in Fastify provider forwards host messages to that logger. For a Fastify instance you construct yourself, pass `toFastifyLogger(app.logger)` from `@def9/fastify` as its `loggerInstance`.

## Headless mode

The only UI is the [admin](admin.md), and it's a module.

```ts
modules: [auth(), { ...billing(), admin: false }, admin()]
```

- **Without `admin()`** the app is headless: the API, typed client and agent tools stay, and the build bundles no React.
- **`admin: false`** leaves one module's screens out.
- **React is an optional peer dependency** of modules with screens, so a headless install doesn't download it.
