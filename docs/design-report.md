# Def9: design report

Dec 12, 2026 · @Jun-Paul Bosque

## Summary

Def9 (pronounced "define") is an open-source TypeScript meta-framework of installable full-stack features: each module carries its own data models, services, API and React UI, all typed from one Zod contract. It takes the module architecture Medusa proved for commerce and makes it general-purpose.

- **Audience:** solo and indie developers shipping side projects who want building blocks (auth, billing, admin, waitlist), not a starter kit they can't take apart.
- **First use case:** admin dashboards. Doc sites come second.
- **Pitch:** add a module and get its table, API, types, admin screens and AI-agent tools, all from one Zod contract.
- **Stack:** a server built on the Fetch standard (Fastify first-class), React for UI, Kysely for the database, Zod for schemas.

**Name and tagline:** *Def9 once. Ship everywhere.* The name refers to the `define*` API at the heart of the framework and to `def`, the keyword that defines a function in Python and Ruby. Write "Def9" in prose and `def9` in code, package names and commands.

## Lexicon

Def9 uses one word for each concept, everywhere: docs, code, CLI output and error messages.

| Term | Meaning | Defined with |
| --- | --- | --- |
| Module | One installable full-stack feature: contract, models, services, handlers and UI | `defineModule` |
| Contract | A module's list of operations, its single source of truth | `defineContract` |
| Operation | One named entry in a contract; becomes a route, a hook and an agent tool | `query`, `mutation`, `resource` |
| Query | An operation that reads; served over GET | `query` |
| Mutation | An operation that changes data; served over POST unless overridden | `mutation` |
| Resource | A model's standard operations (list, get, create, update, remove) derived from one schema | `resource` |
| Handler | The server function that implements an operation; HTTP-free | `defineApiHandler` |
| Raw route | A Fetch handler for what an operation can't express: streams, webhooks, uploads | `defineRawRoute` |
| Model | A table, defined by a Zod schema plus storage options | `defineModel` |
| Service | A module's business logic, reused by handlers, jobs and agents | `defineService` |
| `use()` | How definitions reach each other within a module | built in |
| Layout | A page frame that renders a nav tree and named slots | `defineLayout` |
| Nav | A module's navigation tree, rendered by any layout | `defineNav` |
| Slot | A named place in a layout where widgets can go | `<Slot>` |
| Widget | A small piece of a module shown outside its own pages | `defineWidget` |
| Preset | A bundle of layouts and modules for one use case, such as `@def9/admin` | npm package |
| Adapter | Connects the core to a server, database or agent protocol | `@def9/adapter-*` |
| Integration | Connects module pages to a React router | `@def9/client-*` |
| Agent tool | An operation exposed to AI agents over MCP | `agent: { expose: true }` |
| Install / eject | Use a module as a package, or copy its source into `modules/` to own it | `def9 add`, `def9 eject` |

Each `defineX` function above is also available as `def9.x`: `def9.module`, `def9.contract`, `def9.model`, `def9.service`, `def9.api`, `def9.rawRoute`, `def9.layout`, `def9.nav`, `def9.widget`. The concepts keep their plain names (module, contract, model), never "a def9".

**Wording rules**

- Say **module**, never plugin, extension or feature pack. "Feature" is fine in marketing copy ("install a feature").
- Say **operation**, never endpoint or route, unless you mean the HTTP layer itself.
- Operation names are verbs: `getDue`, `submitReply`. Module IDs are kebab-case nouns: `help-desk`, `billing`.
- The core is **the core**, not the runtime, kernel or engine.

## Brand

Def9 is confident, playful and built for developers: it should feel like a tool, not a corporation.

| Use | Copy |
| --- | --- |
| One-liner (GitHub, social bios) | Contract-first building blocks for indie devs. Def9 once, ship everywhere. |
| npm description | Installable full-stack features for TypeScript: define one Zod contract and get the API, typed React hooks, admin UI and AI-agent tools. |
| README and website hero | Def9 (pronounced "define") is an open-source TypeScript framework of installable full-stack features. Each module, such as auth, billing or an admin panel, ships its own database models, API, React UI and AI-agent tools, all typed from one Zod contract. Add what you need with `npx def9 add`, change what you want, and spend your time shipping instead of wiring. |

**Logo brief**

- **Audience:** indie and solo web developers, Gen Z to younger millennials.
- **Core idea:** define once, ship everywhere.
- **Cues to explore:** the 9 as the hook (a block, a hook or a crate tag); "def" in monospace; building blocks snapping together; a contract seal or stamp.
- **Wordmark:** lowercase `def9`.
- **Avoid:** shipping containers, rockets and anything corporate.

## Core concepts

Every definition takes the module as its first argument and an options object as its second: `define*(module, { ... })`. The module supplies context and types, so nothing else has to be passed or annotated.

- **The module is the root of the type graph.** `defineModule` holds the module's identity: `id`, `config` schema and `contract`. It never imports what depends on it, which rules out circular imports.
- **Dependents link by import.** Models, services and widgets import the module. At runtime they reach each other through a typed `use()`.
- **`use()`** accepts only definitions from the same module, which is checked at the type level. It creates each one on first use, caches it per module and detects cycles.
- **Startup checks:** the core refuses to start if any contract operation lacks a handler or has more than one.

```ts
export const helpDesk = defineModule({
  id: 'help-desk',
  config: z.object({ supportEmail: z.string() }),
  contract,
})
```

A vertical slice lives in one folder: `contract.ts`, `module.ts`, `server/` (models, services, handlers) and `client/` (pages, nav, widgets).

**The `def9` namespace.** Every definition function is also exposed on a `def9` object. Because Def9 is pronounced "define", each call reads as plain English: `def9.module` reads "define module". Named exports (`defineModule`, `defineModel`, ...) stay available for people who prefer them and for better tree-shaking.

```ts
import { def9 } from 'def9'

export const helpDesk = def9.module({ id: 'help-desk', config, contract })
export const tickets  = def9.model(helpDesk, { name: 'tickets', schema })
export const svc      = def9.service(helpDesk, { setup })
export const handlers = def9.api(helpDesk, { getDue: ({ input, use }) => ... })
export const dueSoon  = def9.widget(helpDesk, { title: 'Tickets due', component })
```

## Contract-first API

The contract is the single source of truth: it describes what each operation does, and the core derives the HTTP routes, validation, typed client hooks and agent tools from it. Nobody writes routes or URLs by hand.

```ts
export const contract = defineContract({
  tickets: resource(Ticket, { readOnly: ['id', 'createdAt'], operations: ['list', 'get', 'update'] }),
  getDue: query({
    auth: 'user',
    description: 'Tickets awaiting a reply from the current user',
    input: z.object({ limit: z.coerce.number().max(50).default(10) }),
    output: z.array(TicketSummary),
  }),
  submitReply: mutation({ auth: 'user', input: ReplyInput, output: Reply, invalidates: ['getDue'] }),
})
```

| Declared as | HTTP method | Input sent as | Client hook |
| --- | --- | --- | --- |
| `query` | GET | query string | `useQuery` |
| `mutation` | POST, or an optional `method` override | body | `useMutation` |
| `resource` | GET, POST, PATCH, DELETE by convention | derived per operation | both |

- **Paths** come from the operation key (`getDue` becomes `/api/help-desk/getDue`). One operation can take an optional `path` override.
- **Resources** derive their schemas with Zod: the create body drops `readOnly` fields, and the update body is `.partial()`.
- **Naming convention, enforced by lint:** query names start with `get`, `list`, `search` or `count`. Mutation names are domain verbs such as `submitReply` or `syncInbox`, never HTTP verbs. The core never renames anything.
- **Handlers** are keyed by contract operations and may be split across files. The core checks that each operation is covered exactly once:

```ts
export const ticketHandlers = defineApiHandler(helpDesk, {
  getDue: ({ input, user, use }) => use(ticketsService).due(user.id, input.limit),
})
```

- **Raw routes** (streaming, webhooks, uploads) use `defineRawRoute(module, { method, path, handle: (request: Request) => Response })`.
- **Contract files** may import only Zod and the SDK. They ship to the browser, so this rule is enforced by lint and by the Vite plugin.

## Models, services and database

Business logic lives in services. Handlers are thin HTTP adapters that call them, and each model owns its schema. The database layer is Kysely behind adapters.

```ts
export const tickets = defineModel(helpDesk, {
  name: 'tickets',
  schema: z.object({ id: z.string(), title: z.string(), dueAt: z.date() }),
  primaryKey: 'id',
  generated: ['id'],
  indexes: [['dueAt']],
})

export const ticketsService = defineService(helpDesk, {
  setup: ({ use, config, logger }) => {
    const db = use(tickets, replies)   // Kysely typed with only these tables
    return { due: (userId: string, limit: number) => db.selectFrom('tickets') /* ... */ }
  },
})
```

- **Services** don't know about HTTP, so they can be tested directly and reused by handlers, jobs, webhooks and agents. They can depend on each other through `use()`. They stay private to their module, and other modules go through the contract API.
- **Adapters:** `sqlite` is the zero-setup default, and `postgres` is for shared deployments. Anyone can add more without touching modules. Kysely was chosen over Drizzle because its schemas don't differ per database.
- **Isolation:** one Postgres schema per module (`withSchema`), and an automatic table prefix on SQLite (`help_desk__tickets`). Modules never see each other's tables.
- **Migrations:** each module ships its own, with its own migration table. The core runs them in module order at startup. Portable helpers (`t.json()`, `t.timestamp()`) cover the differences between SQLite and Postgres.
- **Not in v1:** transactions across modules. Files and cache go in `ctx.storage`, not the database.

## Security defaults

The core enforces security by default, so module authors can't forget it.

1. **`auth` is required on every operation** (`'user' | 'admin' | 'public'`). An operation without one fails at startup, and one core auth step runs on every request.
2. **`output` schemas are mandatory.** Responses are serialized through them, so fields you didn't declare, such as tokens or internal IDs, never leak.
3. **Input is always validated** against the contract's Zod schema before the handler runs.
4. **Modules are scoped.** Each module is mounted under its own `/api/<id>` prefix and can't remove the core's middleware.
5. **Local servers are locked down.** When an app runs on localhost, it binds to `127.0.0.1`, checks the `Host` and `Origin` headers against DNS rebinding and cross-site requests, and requires a session token issued at startup.
6. **Heavy and agent-facing routes** get rate limits and body size caps.
7. **Agents get scoped tokens.** Mutations are exposed to agents only when you opt in, and destructive ones require human confirmation (see AI-native).

## Client: hooks, layouts, slots and widgets

The client gets typed TanStack Query hooks from the contract, and pages render inside layouts chosen by app config.

```ts
const api = helpDesk.useApi()
const { data } = api.getDue.useQuery({ limit: 5 })
api.submitReply.useMutation()
```

- **Query keys** are generated from the module, operation and input. Resources invalidate their own cache, and custom mutations declare `invalidates`.
- **Layouts are plain components** (`DashboardLayout`, `DocsLayout`, or custom ones via `defineLayout`) that take only props and slots and never fetch data.
- **Which layout is used:**
  - **Global:** a default in `defineConfig`.
  - **Module:** an override, also in the config.
  - **Page:** a page can opt out.
- **Modules supply navigation data, not chrome.** Each module exports a nav tree, either static or from `defineNav`, and every layout knows how to render it.
- **Widgets** are small slices of a module (`defineWidget(module, {...})`) placed in named slots such as `<Slot name="home.widgets" />`. The app config decides which widgets go in which slot.
- **Routing stays out of module code.** Module pages use `<ModuleLink>` and `useModuleParams()`, never a router directly, so the same module works with any router integration.

```ts
defineConfig({
  layout: DashboardLayout,
  modules: [helpDesk, billing, { module: docs, layout: DocsLayout }],
  slots: { 'home.widgets': [helpDesk.widgets.dueSoon] },
})
```

## Framework-agnostic architecture

Nothing from the host framework reaches module code. The core speaks the Web Fetch standard (a `Request` in, a `Response` out), and thin adapters translate for each server, database and router.

```mermaid
flowchart TB
  M["Your module: contract · models · services · handlers · pages + widgets"] --> C["Core: def9.* / define* · use() · routes, hooks and tools from the contract · startup checks"]
  C --> S["Server adapters: Fetch (Hono, Bun, Workers) · Fastify · MCP · Express, Next.js (later)"]
  C --> D["Database adapters: SQLite (default) · Postgres, via Kysely"]
  C --> R["Client integrations: Vite + TanStack Router · Next.js (later), React only"]
```

The server adapter interface is one `mount(routes)` call. Each route carries `method`, `path`, optional Zod `schema` and `handle(request)`. The Fastify adapter passes the schemas to Fastify for fast serialization, and other adapters only convert request objects. On the client, routing is the only part that depends on the framework, so it sits behind integrations. Hooks, layouts and widgets work in any React app.

## Tooling

The Def9 monorepo runs on Bun, but every published package stays runtime-neutral, so users can run Def9 on Node, Bun or Deno.

| Area | Choice |
| --- | --- |
| Package manager | `bun install` with workspaces for the `@def9/*` packages |
| Scripts and dev CLI | `bun run`, `bunx` |
| Tests | `bun test` for core, contract, services and adapters; Vitest for React components if its DOM setup proves smoother |
| Builds | plain ESM plus `.d.ts` per package, via `bun build` or tsdown |
| Versioning and changelogs | Changesets |
| Publishing | `bun publish` or `npm publish` from CI |
| CI | the full suite on Node (current LTS) and Bun |

- **No Bun-only APIs in published code.** A lint rule forbids `Bun.*` and `bun:*` imports outside dev tooling and the Bun adapter.
- **A Bun server adapter comes almost free:** the Fetch-based core runs directly on `Bun.serve`.
- **The CLI must work with both** `npx def9` and `bunx def9`.

## AI-native

Every app built on the framework can be reached by AI agents automatically, because each contract operation already has a name, description, Zod input and output, and auth rules.

**At runtime**

- **MCP adapter:** turns each operation into an MCP tool, converting its Zod schemas to JSON Schema. Installing a module adds its tools.
- **Per-operation control:** `agent: { expose: true }` opts an operation in. Queries are safe by default. Mutations need explicit opt-in, and destructive ones add `confirm: true` for human approval.
- **Same auth for agents:** agents use scoped tokens. Handlers see the usual `user` plus `actor: 'agent'` for audit logs.
- **In-app assistants:** `defineAgent(module, { tools })` reuses contract operations with the same validation and auth. An `assistant` module can be one of the installable building blocks.

**While developing**

- **One predictable pattern** (`define*(module, {...})`, verb names, the contract as the source of truth) gives coding agents little room to go wrong.
- **Docs for agents:** every module ships an `AGENTS.md`, and the CLI generates an `llms.txt` describing modules, operations, models and slots.
- **Commands agents can drive:** `add`, `describe` (prints the contract as JSON) and `check` (validates without running), with structured errors such as "operation `getDue` has no handler".
- **Self-correction:** `tsc` plus `check` after every edit tells an agent exactly what broke.

## Distribution: install by default, eject to own

Modules are installed as npm packages by default, and any of them can be ejected into the project as source code. A module works identically from `node_modules/` or from `modules/`, and the core can't tell the difference.

|  | Install (default) | Eject |
| --- | --- | --- |
| Command | `npx def9 add billing` | `npx def9 eject billing` |
| Where it lives | npm package, registered in config | source copied into `modules/billing` |
| Updates and security fixes | `npm update` | merged by hand, helped by `npx def9 diff billing` |
| Customization | handler and UI overrides, slots, schema extension | anything |
| Best for | `auth`, `billing` and other security-sensitive modules | heavy changes that extension points can't cover |

- **Dependencies between modules** are declared in the registry (`billing` requires `auth`), and the CLI installs both.
- **Compatibility:** each module declares the core version range it supports through `peerDependencies`, checked at startup.

## Landscape

Several projects cover parts of this idea, but none combines general-purpose vertical modules, a Zod contract as the source of truth, module UI, and a Fetch-based server that runs anywhere.

| Project | What it shares | Where it differs |
| --- | --- | --- |
| [Medusa v2](https://docs.medusajs.com/learn/fundamentals/plugins/create) | Modules with data models, services, API routes, jobs and admin extensions; injection zones for widgets | Commerce-only; file-based routes instead of a contract |
| [Wasp](https://wasp.sh) | A full-stack SaaS framework with end-to-end types; now uses a TypeScript spec | One central spec, not installable vertical modules |
| Backstage | Plugins with frontend and backend parts | Developer portals only; Express-based |
| Vendure, Strapi, Directus | Plugins that bundle server code and admin UI | Each tied to its own commerce or CMS product |
| tRPC, oRPC, ts-rest | A contract that produces typed clients, with many server adapters | No modules, models or UI |
| Refine, React Admin | Strong admin UIs | Frontend only; you bring your own backend |
| Starter kits (ShipFast, Open SaaS, supastarter) | Ship-fast positioning for indie developers | Monolithic boilerplate, hard to take apart |

The gap: building blocks you install one at a time and that own their whole slice, from schema to admin screen to agent tool.

## Scope and roadmap

v0.1 ships the module system, an admin preset and three modules. It's done when someone else builds a module from the docs alone. Aim for 10 to 12 weeks of side-project time.

**Step 0: claim the name**

- [ ] Register `def9.dev`, which was available on 12 Dec 2026. `def9.com` is taken.
- [ ] Create the `@def9` npm organization and publish a placeholder `def9` package (0.0.0 with a README). `def9` and `create-def9` were both free on 12 Dec 2026.
- [x] Create the GitHub organization: [def9dev](https://github.com/def9dev).
- [ ] Claim `def9dev` on X and Bluesky, to match the GitHub organization.
- [ ] Pick a license (MIT or Apache-2.0).

**v0.1**

1. Core: `define*` API, contract with `resource()`, models, services, handlers, `use()`, startup checks
2. Database adapters: SQLite and Postgres
3. Server adapters: Fetch and Fastify
4. Client: hooks, layouts, slots and widgets, with a Vite plus TanStack Router integration
5. `@def9/admin` preset: `DashboardLayout` and CRUD screens generated from resources
6. Modules: `auth`, `admin`, and one with a real integration (Stripe billing or Resend email)
7. Contract `description` and `agent` fields, plus a basic MCP adapter
8. CLI: `npm create def9`, `def9 add`, `def9 eject`, `def9 diff`, `def9 describe`, `def9 check`
9. Monorepo on Bun, with CI running on both Node and Bun, and a Bun server adapter alongside Fetch and Fastify

**Later**

- `@def9/docs` preset: `DocsLayout`, MDX content models, search. This tests whether the core is really generic.
- More modules: `billing`, `waitlist`, `feedback`, `changelog`, `assistant`
- Express and Next.js server adapters, and a Next.js client integration
- `defineJob`, cross-module events, permissions, multi-tenancy (`ctx.tenant` is reserved now)

**How to validate it:** build a real side project on it in a weekend. That becomes the launch demo.

