# Composition

Modules stand alone. They never import each other, call each other's services or read each other's tables. The **app** is the only place that knows which modules are installed, so it's the only place that connects them.

## Links

*Ships right after v0.1, together with billing.*

A link is an app-level relation between models of two modules. Neither module knows about it.

```ts
// app/links.ts
export const userCustomer = defineLink({
  from: auth.models.users,
  to: billing.models.customers,
  cardinality: 'one-to-one',   // 'one-to-many' | 'many-to-many'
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
const customers   = (await ctx.api(billing).customers.getMany({ ids: customerIds })).data
```

What comes back is shaped by the target operation's `output` schema, never raw rows. Calls are batched and deduplicated per request.

### Limits in v1

- **Deleting a record leaves its link rows behind** until cross-module events exist. Reads skip targets that no longer exist.
- **No filtering across a link in one query.** "Customers whose user email contains X" means searching users first, then filtering by those IDs.

### Admin screens

When the admin is installed and both modules have screens, a link adds a widget on each side: a user's page shows their customer and the customer's page links back. Both use each module's `get` operation and the model's `display` field.

## Extension points and bindings

*Ships on Day 1, together with email. Not in v0.1.*

A module that can't finish its job without something from outside declares a gap: an **extension point**. The app fills it with a **binding**.

The first real case is auth's email. Password reset needs mail sent, but auth can't depend on an email module.

```ts
// auth's contract declares the shape
defineContract({
  extensionPoints: {
    sendEmail: extension({
      input: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
      output: z.void(),
    }),
  },
  // ...
})

// auth's server code supplies the default, used when nothing binds it
defineExtensionDefaults(auth, { sendEmail: printToConsole })

// the app binds it in config
defineConfig({
  modules: [auth(), email()],
  bindings: [
    bind(auth.sendEmail, (input, ctx) =>
      ctx.api(email).send({ to: input.to, subject: input.subject, html: input.body })),
  ],
})
```

### Rules

- **Only services call extension points**, through `use()`: `const sendEmail = use(auth.sendEmail)`. Handlers call services and never touch extension points.
- **Side effects come after the commit.** Commit the database work first, then call an extension point that sends, charges or notifies. If it fails, what's left behind (an unused reset token) must be harmless.
- **Bindings are always async**, receive the call's `ctx` as their second argument, and have their output validated with Zod.
- **One binding per extension point.** Two fail at startup.
- **When a binding throws**, the error is raised as `EXTENSION_FAILED`, naming the extension point. It never falls back to the default silently.
- **Add extension points only when a real module needs one.**

### Extension points, events and workflows

| | Extension point | Event (later) | Workflow (maybe, much later) |
| --- | --- | --- | --- |
| What it is | The module **asks** the app for one thing | The module **announces** something happened | Several ordered steps with saved state |
| Listeners | Exactly one, or the default | Zero to many | One process |
| Result | Awaited and used | Ignored | Tracked per step |
| On failure | The operation fails | The operation still succeeds; listeners retry | Resumes, or undoes earlier steps |
| Example | `auth.sendEmail` | `auth.userSignedUp` | checkout: reserve stock, charge, create order |

Rule of thumb: if the module can't finish without the answer, it's an extension point. If it's only telling the world, it's an event.

### Binding through a link (with links)

When links exist, a link can fill an extension point too. Billing's `resolveCustomer` is the planned first case:

```ts
userCustomer.bind(billing.resolveCustomer, async ({ authUser, link }) =>
  link.toFor(authUser.id, {
    onMissing: 'create',
    from: (u) => ({ email: u.email, name: u.name }),
  }))
```

`onMissing: 'create'` creates and links a record the first time it's needed, which covers sign-up without events.

## App-level calls

```ts
// inside a request, in a handler or a context service: the actor comes from the request
const { data } = await api(billing).getMySubscription()

// outside a request: the actor is required
await app.api(billing).as(user).cancelSubscription({ reason })
await app.api(billing).asSystem('seed').createPlan(plan)
```

Handlers and context services receive `api` in their context. Module services outlive any one request and have no actor, so they don't. These docs write `ctx.api()` for this function. Start the app before using `app.api()`.

- **Results** are `{ data, meta }`. `meta.pagination` is present for paginated queries, and `meta` is `null` otherwise.
- **Failures throw a `Def9Error`**, exported from `def9`, with `code`, `kind`, `message`, `details` and `operation`. The code is one the operation declares, or `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN` or `RATE_LIMITED`. [`isError()`](client.md#failures) types the details.
- **A nested failure is not the outer operation's error.** If a handler or service lets a `Def9Error` escape, the REST adapter answers `500 INTERNAL`. Catch it and throw one of your own declared errors to tell the caller more.
- **Nested calls keep the request:** the actor, the request ID in logs, the session token, and any session change the called operation makes. Calls through `app.api()` have no transport, so a session change there has no effect on a cookie.
- **Only installed modules can be called.** Passing another module to `app.api()` is a type error, and both forms throw at runtime.

- `ctx.api(module)` returns that module's public operations, called in-process through the full pipeline. It never exposes services, models or config.
- Outside a request there is no default actor. Forgetting `.as()` is a type error.
- A contract's schemas and metadata are available statically on the module (`billing.contract`).

## Actors

Handlers receive `actor`: `{ kind: 'user', id }`, `{ kind: 'service', id }` for a program such as one using an [API key](auth.md#api-keys), `{ kind: 'system', reason }`, or `null` for an anonymous caller of a public operation. The `agent` kind arrives with agent tokens, and `onBehalfOf` with links.

- `asSystem(reason)` requires a reason. Today it is attached to the operation's log fields as `actor` and `reason`. It will also go into the audit log once there is one.
- The system actor's `authUser.id` is `system`. That ID is reserved: `.as()` and auth providers can't supply it. It is not a stored user, so don't write it to a foreign key.
- **The system actor gets no bypass.** `AuthProvider.hasPermission` receives the user ID `system` and must grant each permission. `@def9/auth` gives it the grants of the `system_admin` role. It goes through the same permission checks and `can` policies as everyone else.
- Agents can never become the system actor. No token scope grants it.
- When a link binding creates a record, it runs as `asSystem('link:userCustomer')` with `onBehalfOf: authUser.id`, so the log shows both who triggered it and what did it.
