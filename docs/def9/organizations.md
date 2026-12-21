# Organizations and tenants

An app is **single-tenant** or **multi-tenant**, and what it has installed decides which. Installing the `organizations` module makes it multi-tenant: each organization is a **tenant**, people belong to several, and they hold a role in each.

```ts
// Single-tenant: the whole app is one space
modules: [auth()]

// Multi-tenant
modules: [auth(), organizations()]
```

There is no separate setting that could disagree with what's installed.

## Two layers

| Word             | Who uses it                       | What it is                                                                |
| ---------------- | --------------------------------- | ------------------------------------------------------------------------- |
| **tenant**       | The core, and every module's code | Whose data this is: `tenant` in handlers and services, `tenantId` on rows |
| **organization** | The `organizations` module        | The entity that serves as the tenant, with members, roles and invites     |

A row in `organizations__organizations` is the organization and the tenant. There is no `tenants` table. A module such as `billing` scopes its data by tenant and never imports the organizations module, so it works in either kind of app.

## Tenants in the core

### Operations that run in a tenant

Set `tenant` on a contract, or on one operation. The contract's value applies to each of its operations, so the client and the admin see it too:

```ts
export const contract = defineContract({
  tenant: "required",
  entity: FeedbackItem,
  operations: {/* … */},
})

// One operation in an app-wide contract
listMine: query({ tenant: "optional" /* … */ })
```

| Value        | Meaning                                                         |
| ------------ | --------------------------------------------------------------- |
| `"required"` | Refuses a call that names no tenant, with `400 TENANT_REQUIRED` |
| `"optional"` | Uses the tenant when the caller names one                       |
| left out     | The operation belongs to the whole app and ignores the header   |

A caller names the tenant in the `Def9-Tenant` header. The [client](client.md) sends it for you:

```ts
const api = createClient({ modules, tenant: () => currentOrganizationId })
```

The header keeps API URLs the same in both kinds of app, so installing `organizations()` later doesn't change a single route.

### How a call is checked

1. Authentication, as before. An anonymous caller gets `401` and learns nothing about tenants.
2. **The tenant.** The tenant provider decides whether the caller may act in the tenant they named. If not, the call fails with `404 TENANT_NOT_FOUND`, whether the tenant exists or not.
3. **Permissions, inside the tenant.** The provider also says which roles the caller holds there. The auth provider counts them, along with the caller's app-wide roles. Roles held in a tenant grant their permissions in that tenant and nowhere else.

Nested calls through `api` run in the same tenant. Jobs and listeners run outside one.

Handlers get `tenant` (`{ id, roles }`) and context services get `tenant` (`{ id }`), `undefined` when the operation doesn't run in one.

### Data that belongs to a tenant

```ts
export const notesModel = defineModel(notes, { tenant: true })
```

`tenant: true` adds an indexed `tenantId` column. The model fills it on `create`, adds it to every read, `update` and `delete`, and never changes it, so a service can't see or touch another tenant's rows, even by ID. Using the model outside a tenant throws.

Create the column in the module's migration:

```ts
import { addEntityColumns, addTenantColumn } from "def9/migrations"

await db.schema
  .createTable("notes")
  .$call(addEntityColumns)
  .$call(addTenantColumn)
  .addColumn("body", "text", (column) => column.notNull())
  .execute()
await db.schema
  .createIndex("notes_tenantId_index")
  .on("notes")
  .column("tenantId")
  .execute()
```

### When the column is created

In the current preview, `tenant: true` adds the field to the model even in a single-tenant app. The [sample migration](../../apps/sample/migrations/0002_organizations.ts) adds the physical column and index whenever that migration runs. Installing `organizations()` changes how the app resolves tenants. It does not generate a migration.

The [planned design](../specs/deferred-tenancy.md) keeps new single-tenant tables free of `tenantId` until the app enables a tenant provider. Existing installations should keep their applied migrations.

### Upgrading a single-tenant app

Without a provider, tenant-scoped rows use the ID `default`. After installing organizations, those rows stay in a reserved organization. Ordinary creation always allocates a new ID, including for the first signup.

Back up the database and verify who should own the existing rows. A signed-in person with the **global** `organizations:organizations.adopt` permission can call `POST /api/v1/organizations/default/adopt` with `{"name":"Original team"}`. The transaction names the reserved organization and grants that person the owner role. This is a separate administrative action even when self-service creation is disabled. The operation returns 409 if the organization is missing or already has members.

An existing membership remains unchanged on upgrade. Review previous assignments separately, especially if the previous release already assigned the default organization. Staff with the global permission to enter any organization can still open it without membership.

### Tenant providers

A module supplies tenants the way the auth module supplies the auth provider. At most one installed module may, and the app needs an auth module too.

```ts
const organizations = defineModule({
  id: "organizations",
  tenantProvider: () => import("./server/tenant.ts"),
  // …
})

// server/tenant.ts
export default defineTenantProvider(organizations, ({ use }) => ({
  async resolve({ user, tenant, can }) {
    const roleId = user && (await use(memberships).roleIn(tenant, user))
    if (roleId) return { id: tenant, roles: [roleId] }
    // Staff act with their own app-wide roles, and none from the tenant.
    if (await can("organizations:organizations.enter")) {
      return { id: tenant, roles: [] }
    }
    return null
  },
}))
```

`resolve` returns null to refuse, and the roles the caller holds in the tenant otherwise. An auth provider's `hasPermission(user, name, scope)` receives them as `scope.roles`, with `scope.tenant`. `can(name)` asks whether the caller holds a permission app-wide.

### Handing out roles

A module that lets callers give roles to others asks `canGrantRoles(roleIds)` in its handler first and passes the answer to its service. The auth provider's `canGrantRoles(user, roles, scope)` decides, counting the roles in `scope` inside a tenant. Without that method the call throws, so a provider that can't compare roles never lets anyone raise their access.

Something that hands out a role later, such as an invite, checks its creator again when it is used. `accessOf(userId, tenant)` answers `can(permission)` and `canGrantRoles(roleIds)` for them as of now. Pass the roles they hold in the tenant as `{ id, roles }`.

## The organizations module

```ts
import organizations from "@def9/organizations"

modules: [auth(), organizations()]
```

### Roles

A member holds one of the app's auth [roles](auth.md#roles-and-permissions) inside each organization they belong to. Roles stay in one catalog, the Roles screen: an organization only says who holds which one.

Whoever creates an organization holds its **owner role**, auth's built-in `system_admin` unless `ownerRole` says otherwise. Inside their organization that grants every permission. Outside it, it grants nothing. An organization always keeps at least one member with the owner role: removing, demoting or the leaving of the last one fails with `409 LAST_OWNER`.

**Nobody can give more access than they have.** To invite someone, change a member's role or remove a member, the caller needs every permission granted by the member's current role and by the new one. Otherwise the call fails with `403 ROLE_NOT_ALLOWED`. The caller's role in this organization and their app-wide roles both count. `auth:roles.manage` skips the check only when held app-wide. Leaving needs no permission.

With auth's own `hasPermission` option, Def9 can't compare permissions and skips this check. Anyone you grant `organizations:members.manage` can then hand out any role in their organization, the owner role included.

### Staff

Someone who holds `organizations:organizations.enter` app-wide, as `system_admin` does, may open any organization, such as to support its members. Inside it they act with their own app-wide roles, and hold none of its roles: `GET /current` gives them `roleId: null`, and they appear in none of its lists. `GET /all` lists every organization for them.

Owning an organization never makes someone staff, because a role held inside one grants nothing outside it.

### Invites

A member who may manage members creates an invite for a role and shares its token, such as in a link. It works once, for a week unless `inviteDays` says otherwise. The person signs in and accepts it. There is no email yet.

Accepting checks the invite's creator again. If they were removed, or their role no longer lets them give the invited role, the invite fails with `400 INVALID_INVITE` and is deleted. The same goes for staff who lose their app-wide role. An admin can create a new one.

### Endpoints

Under `/api/v1/organizations`. The ones under `/current` act in the organization the `Def9-Tenant` header names.

| Method and path                                                                 | Who may call it                                    |
| ------------------------------------------------------------------------------- | -------------------------------------------------- |
| `GET /`                                                                         | Anyone signed in: the organizations they belong to |
| `GET /all`                                                                      | Staff, with `organizations:organizations.enter`    |
| `POST /`                                                                        | Anyone signed in, unless `allowCreate: false`      |
| `GET /current`                                                                  | Members, and staff                                 |
| `PATCH /current`, `DELETE /current`                                             | Members with `organizations:organization.manage`   |
| `POST /current/leave`                                                           | Members                                            |
| `GET /current/members`                                                          | Members                                            |
| `PATCH /current/members/{id}`, `DELETE /current/members/{id}`                   | Members with `organizations:members.manage`        |
| `GET /current/invites`, `POST /current/invites`, `DELETE /current/invites/{id}` | Members with `organizations:members.manage`        |
| `POST /invites/accept`                                                          | Anyone signed in, with an invite's token           |

A member's email and name are copied from their own session when they join, and refreshed when they next act in the organization, so listing members needs no call to the auth module.

### Options

| Option        | Default                         | Meaning                                                                                              |
| ------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `ownerRole`   | `rol_system_admin-built-in`     | The auth role a creator holds, which the organization always keeps a member with                     |
| `allowCreate` | `true`                          | Whether anyone signed in may create an organization                                                  |
| `inviteDays`  | `7`                             | How long an invite works                                                                             |
| `labels`      | `organization`, `organizations` | What the admin will call them, such as workspaces. The API, tables and permissions keep their names. |

## In the admin

The open organization is part of the admin's address, `/admin/o/<id>/…`, so a shared link opens in it, and every call the admin makes sends it in the `Def9-Tenant` header. The switcher at the top of the sidebar opens another one, or creates one.

- **Staff** may open the admin app-wide. They start outside any organization, see the app-wide screens, such as Roles and All organizations, and open any organization from that list.
- **Owners** may open the admin only inside their organization, through the roles they hold there. The admin takes them back to the one they opened last, or their only one, or asks them to create their first. Screens that are app-wide are hidden from them, and the API still refuses their calls.
- **Organization settings** have General, to rename, leave or remove it, Members, to change roles or remove people, and Invites, whose link opens a page to join.

A module's nav items and widgets show only while an organization is open when every operation of its contract runs in a tenant. A nav item sets `staffOnly` or `inTenant` to decide for itself. See [the admin docs](admin.md#organizations).

## Not yet

- **Labels in the admin.** The screens say organization, whatever `labels` says.
- **Owners with a custom owner role** need `auth:roles.manage` in it to see role names. Without it they see role IDs.
- **Jobs and listeners in a tenant.** They run outside one, so they can't use tenant models yet.
- **Personal organizations** for every new account, and nested ones such as workspaces inside a company.
