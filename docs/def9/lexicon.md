# Lexicon

Def9 uses one word for each concept, everywhere: docs, code, CLI output and error messages.

## Building a module

| Term             | Meaning                                                                                                                                                                                     | Defined with                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Module           | One installable part of an app, such as auth or the admin, described by its own contract                                                                                                    | `defineModule`                  |
| Contract         | A module's single source of truth: schemas, config shape, permissions, operations, errors and gaps. It describes the module; the app configures it                                          | `defineContract`                |
| Operation        | One named entry in a contract; becomes a route, a client method, a hook and an agent tool                                                                                                   | `query`, `mutation`, `resource` |
| Query            | An operation that reads; served over GET                                                                                                                                                    | `query`                         |
| Mutation         | An operation that changes data; served over POST unless overridden                                                                                                                          | `mutation`                      |
| Webhook          | A mutation another service sends, with its exact body and chosen headers                                                                                                                    | `webhook`                       |
| Resource         | A model's standard operations (list, get, getMany, create, update, remove) derived from one schema                                                                                          | `resource`                      |
| Handler          | The server function that implements an operation; transport-free: the same handler serves HTTP, MCP and later transports                                                                    | `defineHandlers`                |
| Envelope         | The REST response shape `{ data, error, meta }`                                                                                                                                             | built in                        |
| Error code       | A stable, typed failure an operation can return                                                                                                                                             | `error()` in the contract       |
| Cursor           | An opaque pointer to the next page of a list                                                                                                                                                | `meta.pagination.nextCursor`    |
| Raw route        | A Fetch handler for what an operation can't express: streams, uploads                                                                                                                       | `defineRawRoute`                |
| Model            | A table, defined by a Zod schema plus storage options                                                                                                                                       | `defineModel`                   |
| Service          | A module's business logic, reused by handlers, jobs and agents                                                                                                                              | `defineService`                 |
| `use()`          | How definitions reach each other inside one module, gaps included                                                                                                                           | built in                        |
| Lifetime         | How long a service instance lives: `'context'` or `'module'`                                                                                                                                | `lifetime` on `defineService`   |
| Call context     | One request, job run or script run; context services are created once per call context                                                                                                      | `ctx`                           |
| Migration        | A numbered change applied to the application database                                                                                                                                       | `Migration` with `up(db)`       |
| Permission       | A named capability an operation can require: `{ label?, description }`, optionally inside one group                                                                                         | `definePermissions`, `crud()`   |
| Grant            | An app's decision that a role holds a permission; stored by the auth module                                                                                                                 | auth module                     |
| Role             | A named set of grants assigned to users; `system_admin` is built in and seeded with every permission as normal grants                                                                       | auth module                     |
| Sign-in provider | A service whose accounts people can sign in with, such as Google                                                                                                                            | `signInWith` in `auth()`        |
| Identity         | The link from a user to their account at a sign-in provider                                                                                                                                 | auth module                     |
| Policy           | A resource's server-side ownership rules: a `scope` and per-row `can` checks                                                                                                                | `defineResourcePolicy`          |
| Gap              | Something a module asks the app for because it can't know or do it alone, such as the name a new customer gets in Stripe. It has exactly one answer, from a binding or the module's default | `gap`                           |
| Job              | Background work a module queues from a service or runs on a schedule                                                                                                                        | `defineJob`                     |
| Cache            | Values a module keeps for a while instead of loading them again                                                                                                                             | `defineCache`                   |
| Event            | Something that happened in a module, which it announces for others to react to                                                                                                              | `event`, `events.emit`          |
| Listener         | The app's reaction to a module's event, run in the background                                                                                                                               | `on()` in config                |

## Connecting modules

| Term            | Meaning                                                                                                             | Defined with                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Extension       | A module that adds to other modules from outside them, without changing their code                                  | `adds` in `defineModule`                   |
| Extension point | A place on every module where an extension can add something. The moment before an operation is the only one so far | `before`                                   |
| Addition        | One named thing an extension puts in an extension point, which the app can turn off by that name                    | `adds`                                     |
| Link            | An app-level relation between models of two modules, stored in its own table                                        | `defineLink`                               |
| Binding         | What the app fills a module's gap with                                                                              | `bind()` in config, `link.bind`            |
| `ctx.api()`     | A module's public operations, called in-process during a request                                                    | built in                                   |
| `app.api()`     | The same, outside a request, with an explicit actor                                                                 | built in                                   |
| Session effect  | A transport-neutral way for a handler to sign someone in or out; HTTP turns it into a cookie                        | `ctx.session.set()`, `ctx.session.clear()` |
| Actor           | Who a call runs as: `user`, `service`, `agent` or `system`                                                          | built in                                   |

## UI

| Term   | Meaning                                               | Defined with  |
| ------ | ----------------------------------------------------- | ------------- |
| Admin  | The React app made of every module's screens          | `@def9/admin` |
| Page   | A module's screen in the admin, under the module's ID | `defineAdmin` |
| Slot   | A named place in the admin where widgets can go       | built in      |
| Widget | A small piece of a module shown outside its own pages | `defineAdmin` |

## Platform

| Term            | Meaning                                                                                                       | Defined with                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Core            | The framework itself: definitions, pipeline, startup checks                                                   | `@def9/core`                                  |
| Adapter         | A package that connects the core to a server, database or cache, set in the app's config instead of `modules` | a provider interface, such as `CacheProvider` |
| Integration     | Connects module pages to a React router                                                                       | `@def9/client-*`                              |
| Auth provider   | The core interface that resolves who is calling                                                               | `AuthProvider`                                |
| Strategy        | One way the auth module signs people in: local, OIDC, Clerk                                                   | `defineAuthStrategy`                          |
| Agent tool      | An operation exposed to AI agents over MCP                                                                    | `agent: { expose: true }`                     |
| Install / eject | Use a module as a package, or copy its source into `modules/`                                                 | `def9 add`, `def9 eject`                      |
| Headless        | Running or building without the admin                                                                         | no `admin()`, or `admin: false` on a module   |

## The `def9` namespace

Each `defineX` function is also available as `def9.x`: `def9.module`, `def9.contract`, `def9.model`, `def9.service`, `def9.handlers`, `def9.rawRoute`, `def9.migration`, `def9.link`. Because Def9 is pronounced "define", `def9.module` reads "define module". The concepts keep their plain names: module, contract, model, never "a def9".

## Wording rules

- Say **module**, never plugin or feature pack. "Feature" is fine in marketing copy ("install a feature").
- Say **extension** only for a module that adds to others, and **addition** for each thing it adds, never add-on or plugin.
- Say **operation**, never endpoint or route, unless you mean the HTTP layer itself.
- Say **link** for an app-level relation between modules, never join or association.
- Say **gap** for what a module asks the app for, and **extension point** for a place where an extension can add something, never hook. React owns "hook" in Def9.
- Operation names are verbs: `getTop`, `submitVote`. Module IDs are kebab-case nouns: `feedback`, `billing`.
- The core is **the core**, not the runtime, kernel or engine.
- Write "Def9" in prose and `def9` in code and commands. Its packages are `@def9/*`.
