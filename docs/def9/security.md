# Security defaults

The core enforces security by default, so module authors can't forget it.

1. **Every operation requires an authenticated caller unless it opts out.** `auth` is `'public' | 'authenticated' | { permission }` and defaults to `'authenticated'`, so forgetting it protects the operation instead of exposing it. One core auth step runs on every request.
2. **An auth provider must be installed** whenever any operation isn't `'public'`. Otherwise the app refuses to start, and the error names the operation and says to add a provider or set `auth: 'public'`. Removing the auth module never leaves a protected operation open.
3. **`output` schemas are mandatory.** Responses are serialized through them, so fields you didn't declare, such as password hashes, tokens or internal IDs, never leak. This also holds for data read across links.
4. **Input is always validated** against the contract's Zod schema before the handler runs.
5. **In-process calls run the same pipeline.** `ctx.api()` and `app.api()` skip only routing, rate limits and body caps. There's no internal back door.
6. **No bypass, for anyone.** Every call goes through the same auth level, permission and policy checks. `system_admin` is a normal role whose grants are seeded, and the system actor runs with those grants.
7. **No implicit actors.** Outside a request, every call names its actor. `asSystem(reason)` requires a reason, which goes into the audit log.
8. **Modules are scoped.** Each module is mounted under its own `/api/v1/<id>` prefix, can't remove the core's middleware, and can't reach another module's tables or services.
9. **Local servers are locked down.** When an app runs on localhost, it binds to `127.0.0.1`, checks the `Host` and `Origin` headers against DNS rebinding and cross-site requests, and requires a session token issued at startup.
10. **Heavy and agent-facing routes** get rate limits and body size caps.
11. **Agents get scoped tokens** and can never act as the system actor. Mutations are exposed to agents only when you opt in, and destructive ones require human confirmation. See [ai-native.md](ai-native.md).

## Permissions and policies

- **Permissions** answer "may this user do this kind of thing at all?" They're declared in the contract and checked by the core through the auth provider.
- **`can` policies** answer "may this user do this to *this* record?" They need the row, so they live on the server, next to the handlers.

## Ownership policies

`auth` and permissions decide whether someone may do a kind of thing at all. Ownership decides whether they may do it to a particular record.

### Custom operations

Custom operations (`hideItem`, `submitVote`) have a service, so ownership checks are plain code there:

```ts
if (item.ownerId !== ctx.user.id) throw ctx.error('FORBIDDEN')
```

### Resource operations

Resource operations are generated and have no service of their own, so they take a declared policy:

```ts
// server/policies.ts
export const itemPolicy = defineResourcePolicy(feedback, 'items', {
  scope: ({ qb, user, can }) =>
    can('items.moderate') ? qb : qb.where('ownerId', '=', user.id),
  can: {
    update: ({ row, user }) => row.ownerId === user.id,
    remove: ({ row, user, can }) => row.ownerId === user.id || can('items.moderate'),
  },
})
```

```ts
// contract.ts: the resource names its owner column
items: resource(Item, { auth: 'authenticated', ownedBy: 'ownerId' })
```

### How it runs

12. The `auth` level or permission is checked first.
13. **`scope` filters the query** for `list`, `get`, `getMany`, `update` and `remove`, so rows outside it are never loaded.
14. **A row outside the scope returns `NOT_FOUND`**, never `FORBIDDEN`, so nobody can learn that someone else's record exists.
15. **For a row inside the scope, `can.update` and `can.remove` decide.** False returns `FORBIDDEN`.
16. **`create` sets the owner** from `ctx.user.id` through `ownedBy`, so clients can't create rows owned by someone else. The owner column is read-only for clients.

### Safety nets

- **Link reads are scoped.** `getMany` across a link applies the target resource's scope for whoever is calling.
- **The system actor gets no special pass.** A policy sees `actor.kind === 'system'` and must allow it on purpose.
- **`can` in a policy** is the same permission check as `auth: { permission }`, resolved through the auth provider.
- **`def9 check` warns** about any resource with `auth: 'authenticated'` that allows `update` or `remove` but has no policy: "every signed-in user can edit every row."
