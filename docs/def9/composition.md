# Composition

Most modules stand alone. The **app** is the only place that knows which modules are installed, so it connects them. A module that needs another one says so in its definition, as [an extension](#extensions) does. No module ever calls another one's services or reads its tables.

## Links

_Planned. Billing works without links, through a binding for `resolveCustomer`. The examples show how one could replace it._

A link is an app-level relation between models of two modules. Neither module knows about it.

```ts
// app/links.ts
export const userCustomer = defineLink({
  from: auth.models.users,
  to: billing.models.customers,
  cardinality: "one-to-one", // 'one-to-many' | 'many-to-many'
})
```

```ts
defineConfig({ modules: [auth(), billing()], links: [userCustomer] })
```

- The core creates and migrates a link table, such as `link__auth_users__billing_customers (fromId, toId, createdAt)`. Cardinality decides its unique constraints.
- Link table migrations follow the app’s Kysely migration history.
- A link only compiles if both modules are installed. The link is the app's declaration that it uses both.
- Both ends must be models with `get` and `getMany` operations. `resource()` provides them.
- Links are registered explicitly in config, never loaded from a file by convention, so `def9 describe` and agents can see every one.

### Reading across a link

```ts
const customerIds = await userCustomer.toFor(authUser.id)
const customers = (
  await ctx.api(billing).customers.getMany({ ids: customerIds })
).data
```

What comes back is shaped by the target operation's `output` schema, never raw rows. Calls are batched and deduplicated per request.

### Limits in v1

- **Deleting a record leaves its link rows behind** until cross-module events exist. Reads skip targets that no longer exist.
- **No filtering across a link in one query.** "Customers whose user email contains X" means searching users first, then filtering by those IDs.

### Admin screens

When the admin is installed and both modules have screens, a link adds a widget on each side: a user's page shows their customer and the customer's page links back. Both use each module's `get` operation and the model's `display` field.

## Gaps and bindings

A module that can't finish its job without something from outside declares a **gap**. The app fills it with a **binding**. If the app doesn't, the module's default runs. Only the app can fill a gap, never [an extension](#extensions).

The planned first case is auth's email: password reset needs mail sent, but auth can't depend on an email module. Auth declares `sendEmail` once an email provider is chosen.

```ts
// contract.ts: the module declares the shape
import { defineContract, gap } from "@def9/core"

export const contract = defineContract({
  gaps: {
    sendEmail: gap({
      description: "Sends one email.",
      input: z.object({
        to: z.string(),
        subject: z.string(),
        body: z.string(),
      }),
      output: z.void(),
    }),
  },
  // ...
})

// server/services.ts: a context service calls it through use()
const mail = defineService(auth, {
  setup: ({ use }) => ({ send: use(auth.contract.gaps.sendEmail) }),
})

// server/handlers.ts: the module's default, used when the app doesn't fill it
export default defineHandlers(auth, handlers, {
  gaps: { sendEmail: printToConsole },
})

// def9.config.ts: the app fills it
import { bind, defineConfig } from "@def9/core"

export default defineConfig({
  modules: [auth(), email()],
  bindings: [
    bind(auth.contract.gaps.sendEmail, async (input, { api }) => {
      await api(email).send({
        to: input.to,
        subject: input.subject,
        html: input.body,
      })
    }),
  ],
})
```

### Rules

- **Only context services call gaps**, through `use()`. Handlers call services and never touch gaps. Module services can't either, because they have no caller for the binding to act as. Both fail at type-check and at runtime.
- **Side effects come after the commit.** Commit the database work first, then call a gap that sends, charges or notifies. If it fails, what's left behind (an unused reset token) must be harmless.
- **Bindings are always async.** They receive the validated input, and a context with the calling operation's `api` and `logger`. Def9 validates their output against the gap's `output` schema before the module sees it.
- **One binding per gap.** Two fail when the config is defined, and so does a binding for a module that isn't installed.
- **Every gap needs a binding or a default.** One with neither stops the app at startup, naming the gap.
- **When a binding or default throws**, or returns what the output schema refuses, the operation fails with `500 GAP_FAILED`, whose `details.gap` names the gap, such as `auth.sendEmail`. The error itself goes to the log, never to the caller. Def9 never falls back to the default. A service that can carry on without it can catch `GapFailedError` from `@def9/core/server`.
- **A repeat with the same `Idempotency-Key`** gets that failure again, because the operation ran.
- **Bad input from the module** fails as `500 INTERNAL`, because it's a bug in the module, not in the binding.
- **Add gaps only when a real module needs one.**

### Gaps, events and workflows

|            | Gap                                       | Event                                         | Workflow (maybe, much later)                  |
| ---------- | ----------------------------------------- | --------------------------------------------- | --------------------------------------------- |
| What it is | The module **asks** the app for one thing | The module **announces** something happened   | Several ordered steps with saved state        |
| Listeners  | Exactly one, or the default               | Zero to many                                  | One process                                   |
| Result     | Awaited and used                          | Ignored                                       | Tracked per step                              |
| On failure | The operation fails                       | The operation still succeeds; listeners retry | Resumes, or undoes earlier steps              |
| Example    | `auth.sendEmail`                          | `auth.userSignedUp`                           | checkout: reserve stock, charge, create order |

Rule of thumb: if the module can't finish without the answer, it's a gap. If it's only telling the world, it's an event.

## Extensions

An extension is a module that adds to other modules from outside them. `adds` in `defineModule()` gives each addition a name and a place, and `defineHandlers()` holds its code under the same name. See [Extensions](../../apps/docs/content/docs/%28guide%29/extensions.mdx) for usage, and [the ticket](../../.scratch/extensions/issues/04-declaration.md) that settled how one is declared.

`before(module, operation)` is the only place so far. [More places are decided](../../.scratch/extensions/issues/05-open-places.md) but not built. The rules below are a first version, because [what an extension may do there](../../.scratch/extensions/issues/06-operations.md) isn't decided yet.

### Rules

- **It can only refuse.** The input it gets is a copy, and what it returns is ignored.
- **It runs last.** Access, tenant, permission and input are checked first, so nobody learns more from it than from the operation. Resource policies look at the record, so they come after it.
- **It runs for every caller:** requests, `api()` calls between modules, jobs and listeners.
- **It acts as the caller,** in their tenant. Its `api` has the same actor, so an extension never widens anyone's access.
- **It doesn't start itself again.** A call it makes, also through other modules, skips this one addition and no other.
- **`refuse(reason)` is final.** It holds even when the code forgets to throw it, or catches it. The caller gets `EXTENSION_REFUSED`, of kind `forbidden`, with the reason as its message.
- **It fails closed.** When it throws, the operation doesn't run. The caller gets `EXTENSION_FAILED`, and the error goes to the log.
- **An `Idempotency-Key` stays unused** when an addition refuses or fails, so the caller can try again with it. A repeat of an answered request gets the stored answer, whatever an extension would say now.
- **Several run in config order,** and the first refusal wins.
- **It isn't part of a transaction.** Two calls at the same moment can both pass a count.

### What the app checks

- **Every place and every module in `needs` must be installed.** `defineConfig()` checks that, not the import, so an app can turn off an addition that doesn't fit: `{ ...planLimits(), adds: { memberLimit: false } }`.
- **Another copy of a module counts as missing,** and the message tells the two apart.
- **Migrations** of the modules it adds to run first, also when the addition is turned off.
- **`needs` isn't in the module's static type.** Otherwise a package's declarations would copy the whole contract of each module it calls.

## Events and listeners

A module **announces** what happened with an event. The app decides who reacts, with a **listener**. The module never knows who listens, and listeners never change what the operation returns.

See [Background jobs and events](../../apps/docs/content/docs/%28guide%29/jobs-and-events.mdx) for usage.

### Rules

- **Services emit** the module's own events with `events.emit(event, payload)`, which resolves with the event's `evt_` ID. The payload is checked by the event's schema and must survive JSON. A bad payload, or another module's event, throws.
- **Inside `transaction()`**, delivery waits for the commit. A rollback drops the event, so no listener hears about a change that was never stored.
- **Each listener runs as a background [job](jobs.md)**, one per event, as the system actor with `listener:<name>` as the reason. It gets the payload and a context with `event` (`id`, `name`, `emittedAt`), `attempt`, `signal`, `api` and `logger`.
- **A failing listener never fails the operation.** It is retried with backoff, 5 tries by default, then marked failed in the job store and logged. Set `attempts`, `backoffMs` and `timeoutMs` in `on()`.
- **Listeners are durable when the job store is.** With the default `memoryJobs()`, events waiting for a listener are lost when the app stops. Use `sqliteJobs()` or `postgresJobs()` in production.
- **A listener can run more than once** for one event, after a crash or a lost lease. `event.id` is the same each time, so use it to skip work already done.
- **Name each listener**, in camelCase and unique in the app. Its name is stored with each queued delivery, so keep it stable.
- **An event nobody listens to costs nothing**: emitting checks the payload and stores nothing. Outside an app, as in `createModuleRunner()`, there are no listeners.
- **Name events in the past tense**, for what happened: `userSignedUp`, `orderPlaced`.

### Binding through a link (with links)

When links exist, a link can fill a gap too. Today the app binds billing's `resolveCustomer` with a function. A link could do it instead:

```ts
userCustomer.bind(billing.resolveCustomer, async ({ authUser, link }) =>
  link.toFor(authUser.id, {
    onMissing: "create",
    from: (u) => ({ email: u.email, name: u.name }),
  })
)
```

`onMissing: 'create'` creates and links a record the first time it's needed, which covers sign-up without events.

## App-level calls

```ts
// inside a request, in a handler or a context service: the actor comes from the request
const { data } = await api(billing).getAccount()

// outside a request: the actor is required
await app.api(billing).as(user).getAccount()
await app.api(auth).asSystem("seed").createRole(role)
await app.api(billing).asPublic().listPlans()
```

Handlers and context services receive `api` in their context. Module services outlive any one request and have no actor, so they don't. These docs write `ctx.api()` for this function. Start the app before using `app.api()`.

- **Results** are `{ data, meta }`. `meta.pagination` is present for paginated queries, and `meta` is `null` otherwise.
- **Failures throw a `Def9Error`**, exported from `@def9/core`, with `code`, `kind`, `message`, `details` and `operation`. The code is one the operation declares, or `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `RATE_LIMITED`, `GAP_FAILED`, `EXTENSION_REFUSED` or `EXTENSION_FAILED`. [`isError()`](client.md#failures) types the details.
- **A nested failure is not the outer operation's error.** If a handler or service lets a `Def9Error` escape, the REST adapter answers `500 INTERNAL`. Catch it and throw one of your own declared errors to tell the caller more.
- **Nested calls keep the request:** the actor, the request ID in logs, the session token, and any session change the called operation makes. Calls through `app.api()` have no transport, so a session change there has no effect on a cookie.
- **Only installed modules can be called.** Passing another module to `app.api()` is a type error, and both forms throw at runtime. The module is found by its ID, so another copy of it, such as one that a bundler made, reaches the installed one.

- `ctx.api(module)` returns that module's public operations, called in-process through the full pipeline. It never exposes services, models or config.
- Outside a request there is no default actor. Forgetting `.as()` is a type error.
- A contract's schemas and metadata are available statically on the module (`billing.contract`).

## Actors

Handlers receive `actor`: `{ kind: 'user', id }`, `{ kind: 'service', id }` for a program such as one using an [API key](auth.md#api-keys), `{ kind: 'system', reason }`, or `null` for an anonymous caller of a public operation. The `agent` kind arrives with agent tokens, and `onBehalfOf` with links.

- `asPublic()` calls as nobody, and its types offer only operations with `auth: "public"`. The answer doesn't depend on who asked, so it's safe to cache for everyone.
- `asSystem(reason)` requires a reason. Today it is attached to the operation's log fields as `actor` and `reason`. It will also go into the audit log once there is one.
- The system actor's `authUser.id` is `system`. That ID is reserved: `.as()` and auth providers can't supply it. It is not a stored user, so don't write it to a foreign key.
- **The system actor gets no bypass.** `AuthProvider.hasPermission` receives the user ID `system` and must grant each permission. `@def9/auth` gives it the grants of the `system_admin` role. It goes through the same permission checks and `can` policies as everyone else.
- Agents can never become the system actor. No token scope grants it.
- When a link binding creates a record, it runs as `asSystem('link:userCustomer')` with `onBehalfOf: authUser.id`, so the log shows both who triggered it and what did it.
