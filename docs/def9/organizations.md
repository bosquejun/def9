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

`tenant` is `"required"`, `"optional"` or left out, on a contract or one operation. It is in the contract so the client and the admin see it too. See [Tenants](../../apps/docs/content/docs/%28modules%29/organizations/tenants.mdx) for usage.

The `Def9-Tenant` header keeps API URLs the same in both kinds of app, so installing `organizations()` later doesn't change a single route.

### How a call is checked

1. Authentication, as before. An anonymous caller gets `401` and learns nothing about tenants.
2. **The tenant.** The tenant provider decides whether the caller may act in the tenant they named. If not, the call fails with `404 TENANT_NOT_FOUND`, whether the tenant exists or not.
3. **Permissions, inside the tenant.** The provider also says which roles the caller holds there. The auth provider counts them, along with the caller's app-wide roles. Roles held in a tenant grant their permissions in that tenant and nowhere else.

Nested calls through `api` run in the same tenant. Jobs and listeners run outside one.

Handlers get `tenant` (`{ id, roles }`) and context services get `tenant` (`{ id }`), `undefined` when the operation doesn't run in one.

### Data that belongs to a tenant

`tenant: true` on a model adds an indexed `tenantId` column. The model fills it on `create`, adds it to every read, `update` and `delete`, and never changes it, so a service can't see or touch another tenant's rows, even by ID. Using the model outside a tenant throws.

### When the column is created

In the current preview, `tenant: true` adds the field to the model even in a single-tenant app. The [sample migration](../../apps/sample/migrations/0002_organizations.ts) adds the physical column and index whenever that migration runs. Installing `organizations()` changes how the app resolves tenants. It does not generate a migration.

The [planned design](../specs/deferred-tenancy.md) keeps new single-tenant tables free of `tenantId` until the app enables a tenant provider. Existing installations should keep their applied migrations.

### Upgrading a single-tenant app

Without a provider, tenant-scoped rows use the ID `default`. After installing organizations, those rows stay in a reserved one, which the admin calls **Existing data**. Ordinary creation always allocates a new ID, including for the first signup.

Back up the database and verify who should own the existing rows. A signed-in person with the **global** `organizations:organizations.adopt` permission can call `POST /api/v1/organizations/default/adopt` with `{"name":"Original team"}`. The transaction names the reserved organization and grants that person the owner role. This is a separate administrative action even when self-service creation is disabled. The operation returns 409 if the organization is missing or already has members.

The admin offers the same under **All organizations**. The notice there shows only when an installed module keeps rows in the `default` tenant, which `GET /api/v1/organizations/default` answers with `waiting`. It asks the tables each time through `tenantHasData()` in the handler, because the migration that reserves the organization runs before the app's own and can't know. So every app has that row, and `GET /all` leaves it out until someone adopts it.

Until then nobody can open it, whoever they are, since it has no members. Managing it by ID, or making an owner invite for it, fails with `409 NOT_ADOPTED`. Removing it would strand the rows, since no other organization can have the ID `default`, and a member would keep anyone from adopting it. Invites made before that don't work either.

An existing membership remains unchanged on upgrade. Review previous assignments separately, especially if the previous release already assigned the default organization. Nobody opens it without a membership.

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
  async resolve({ user, tenant }) {
    const roleId = user && (await use(memberships).roleIn(tenant, user))
    return roleId ? { id: tenant, roles: [roleId] } : null
  },
}))
```

`tenant` is what the caller named: an ID, or another name the provider knows, such as an organization's slug. `resolve` returns null to refuse, and otherwise the tenant's ID with the roles the caller holds there. Services and `tenantId` columns only ever see the ID.

An organization gets its slug when it's created, chosen by whoever creates it or made from the name, and keeps it through renames so shared links keep working. A slug never holds `_`, which every ID does, so the two can't be confused. Older `/admin/o/<id>/…` links still open. An auth provider's `hasPermission(user, name, scope)` receives them as `scope.roles`, with `scope.tenant`. Given a scope, only those roles count, never the ones the user holds app-wide. A provider of your own has to keep to that.

`sharedRoles` lists roles that any tenant may hold though they belong to none, such as the one owners get.

`isInviteOpen({ invite, accessOf })` says whether an invite would still work, so auth can [let its person in](auth.md#invites-while-sign-up-is-off) while sign-up is off. Check with `accessOf` that whoever made it still could.

`leaveTenants(userId)` takes someone out of every tenant before their account is removed, or answers with the reason they can't go. A module that removes accounts calls `leaveTenants` from its handler or resource policy, which throws `IN_USE` with that reason.

`resolve` also gets `can(name)`, which asks whether the caller holds a permission app-wide. A provider that lets someone in that way returns the roles they act with there.

### Handing out roles

A module that lets callers give roles to others asks `canGrantRoles(roleIds)` in its handler first and passes the answer to its service. The auth provider's `canGrantRoles(user, roles, scope)` decides. Inside a tenant, only the roles in `scope` count. Without that method the call throws, so a provider that can't compare roles never lets anyone raise their access.

Something that hands out a role later, such as an invite, checks its creator again when it is used. `accessOf(userId, tenant)` answers `can(permission)` and `canGrantRoles(roleIds)` for them as of now. Pass the roles they hold in the tenant as `{ id, roles }`. For an account that was removed, both answer no.

## The organizations module

```ts
import organizations from "@def9/organizations"

modules: [auth(), organizations()]
```

### Creating one

A new organization has a name, a slug and an optional logo. `createOrganization` makes the caller its first member, with the owner role. With `allowCreate: false`, only people who hold `organizations:organizations.create` app-wide can call it.

- **The slug is final.** Changing one would break links and every place that stores it. A chosen slug that's taken fails with `409 SLUG_TAKEN` instead of quietly becoming another, and names a free one in `details.free`. A slug made from the name takes the next free one.
- **A logo is a `data:` URL in the organization's own row**, because Def9 has no file storage. It's a PNG, JPEG or WebP image of at most 32 KB, checked by how its data starts. SVG is refused, since it can hold scripts. The admin draws the image someone picks at a smaller size before it sends it. `GET /all` leaves logos out, so a page of organizations stays small.

`createOrganizationForOwner` sets one up for someone else. It needs `organizations:organizations.create` app-wide, which `system_admin` has, and returns the organization with an invite for its first owner. Whoever creates it doesn't join it and gains no access to it. API keys and the app's own code may call it too.

`GET /rules` tells a page which of these the caller may do, so it can hide the rest.

### Roles

A member holds one role inside each organization they belong to: auth's built-in `Owner`, or [a role of that organization](auth.md#roles-of-an-organization). Whoever has `auth:roles.manage` there, as owners do, creates and edits its roles. No other organization can see, change or give them, and neither can the people who run the app. The app's own roles can't be held inside an organization.

The first member of an organization holds its **owner role**, auth's built-in `Owner` (`rol_tenant_owner-built-in`) unless `ownerRole` says otherwise. Inside their organization that grants every permission that counts there. Outside it, it grants nothing, and nobody can hold it app-wide. From then on, an organization always keeps at least one member with the owner role: removing, demoting or the leaving of the last one fails with `409 LAST_OWNER`.

**Nobody can give more access than they have.** To invite someone, change a member's role or remove a member, the caller needs every permission granted by the member's current role and by the new one. Otherwise the call fails with `403 ROLE_NOT_ALLOWED`. Only the caller's role in this organization counts. `auth:roles.manage` skips the check only outside organizations, where it's held app-wide. Leaving needs no permission.

Permissions declared with `scope: "app"`, such as listing every organization, grant nothing through a role held inside one. So the check leaves them out there, and an owner can manage a member whose role was copied with some.

Owners used to hold `system_admin` in their organization. Migration `0007_owner_role` moved them and unused owner invites to `Owner`. An `ownerRole` that still names `system_admin` means `Owner`. Between `def9 migrate` and the first start of the new version, `Owner` doesn't exist yet and owners have no access.

With auth's own `hasPermission` option, Def9 can't compare permissions and skips this check. Anyone you grant `organizations:members.manage` can then hand out any role in their organization, the owner role included.

### Who runs the app

The platform and its organizations are separate. **App-wide roles count only outside organizations, and roles held in one count only inside it.** `system_admin` is no exception, so nobody acts in an organization without belonging to it. An admin who joins one holds only the role they got there.

From outside, app-wide permissions cover the little it takes to run organizations, and none of what is in them:

| Route                                       | Permission             |
| ------------------------------------------- | ---------------------- |
| `GET /all`, `GET /all/{id}`                 | `organizations.read`   |
| `POST /all`, `POST /all/owner-invites/{id}` | `organizations.create` |
| `PATCH /all/{id}`                           | `organizations.update` |
| `DELETE /all/{id}`                          | `organizations.remove` |
| `POST /default/adopt`                       | `organizations.adopt`  |

**A password reset crosses this line.** Without email, staff with `auth:users.update` hand reset links to people, and `createResetToken` compares app-wide roles only. So they can sign in as an owner. Closing this takes self-service resets, which need email.

**Removing an account ends its memberships, and an only owner can't be removed.** Letting admins send a new owner link instead would let them into an organization with data. If the owner is gone for good, a password reset for their account is the way out. The memberships end in their own transaction just before the account is removed, because one can't span modules. So if another module's foreign key then stops the removal, the person has already left their organizations.

**API keys belong to one place.** `createApiKey` with the `Def9-Tenant` header makes a key of that organization, for which the creator needs `auth:apiKeys.manage` there. Without it, the key is the app's own. An organization's key acts in it with the roles it was given, and gets `404 TENANT_NOT_FOUND` in any other and `403` for whatever takes a permission outside. The app's own keys, like the people who run it, only manage organizations from outside. `listApiKeys` and `revokeApiKey` see only the keys of the place they're called in.

The auth provider says so with `tenantAccess: { id, roles }` on the caller, and the tenant provider lets such a caller into that one tenant while it exists. The core refuses any other, whatever the tenant provider answers. A `bearer({ verify })` of your own can return `tenantAccess` too.

`asSystem()` and jobs run outside organizations too, since neither can name one.

Before this, `organizations.enter` let staff open any organization with their own roles. It's gone, and grants of it do nothing.

### Invites

A member who may manage members creates an invite for a role and shares its token, such as in a link. It works once, for a week unless `inviteDays` says otherwise. The person signs in and accepts it. There is no email yet.

Accepting checks the invite's creator again. If they were removed, or their role no longer lets them give the invited role, the invite fails with `400 INVALID_INVITE` and is deleted. Another member can create a new one.

The invite that comes with an organization made for someone else follows a rule of its own, because its creator may hold nothing but `organizations.create`. It works while they still hold that and the organization has no owner. After that, the usual check applies. So the permission makes one first owner per organization, and never opens a way into one that has an owner.

`POST /all/owner-invites/{id}` replaces that invite when it was lost or expired. It fails with `409 OWNER_INVITE_UNAVAILABLE` once the organization has an owner, and with `409 NOT_ADOPTED` for the default organization, which holds a single-tenant app's data and is only ever adopted.

`previewInvite` says which organization an invite is for and whether it makes an owner, without signing in, because the person may have no account yet. It gives nothing else away, doesn't use the invite up, and fails the way accepting would.

### Brand

An organization's pages in the admin carry its name and logo in place of the app's: the sign-in page at its address, the page an invite link opens, and everything inside it, down to the browser tab and the loader. The name and logo are the whole brand: colors, type and layout stay the app's in every organization. A page that isn't one organization's keeps the app's own.

`GET /brands/{id}` returns them for a slug or an ID, to anyone, because the sign-in page needs them before there is a session. So **anyone who knows an organization's slug can see its name and logo**, and nothing else of it. An app that can't allow that refuses `getOrganizationBrand` with an [extension](composition.md#extensions), and those pages keep the app's brand.

- **Only slugs that nobody has count toward its limit**, 30 in 15 minutes for one address. Someone who tries many to learn who uses the app runs out, while an office of any size that opens its own organization doesn't. Past the limit, real ones are refused as well, or the difference would give them away.
- **Sign-in never depends on it.** When the lookup fails or takes 5 seconds, the page shows the app's brand and works as usual. It asks again once someone signs in, so an extension can also refuse only strangers.
- **The page starts out neutral.** The server sends the same HTML for every address, with the app's title and icon in the tab and a plain ring for a loader, and the browser fills in the rest. So a link preview, such as in a chat app, shows the app's name, also for an invite.

### Endpoints

The [Organizations page](../../apps/docs/content/docs/%28modules%29/organizations/index.mdx) and the pages under it list every operation and who may call it, from the contract.

A member's email and name are copied from their own session when they join, and refreshed when they next act in the organization, so listing members needs no call to the auth module.

### Options

See the [Organizations page](../../apps/docs/content/docs/%28modules%29/organizations/index.mdx).

## In the admin

The open organization is part of the admin's address, `/admin/o/<slug>/…`, so a shared link opens in it, and every call the admin makes sends it in the `Def9-Tenant` header. The switcher, in the logo's place at the top of the sidebar, shows the open one, opens another, or creates one. An organization's logo, or its initials, stand for it wherever it shows.

- **Staff** may open the admin app-wide. They start on the **Platform**, outside any organization, which has the app-wide screens, such as Users and All organizations. That list manages organizations from outside. Staff open only those they belong to, and see only its screens inside one. A link to an app-wide page there offers to open it on the platform. With `organizations.create`, they also choose who owns a new one: themselves, or someone else who gets a link.
- **Owners** may open the admin only inside their organization, through the roles they hold there. The admin takes them back to the one they opened last, or their only one, or asks them to create their first. Screens that are app-wide are hidden from them, and the API still refuses their calls.
- **Someone with an invite link** gets a sign-in page with the organization's [brand](#brand), which says what they're invited as, and can create an account there. The link stays in the address, so it's still there after they sign in, also with Google or GitHub. They then join with one button.
- **Organization settings** have General, to change its name and logo, leave it or remove it, Members, to change roles or remove people, and Invites, whose link opens a page to join. They offer only the roles the person may give, and no actions on members with more access than they have.

A module's nav items and widgets show only while an organization is open when every operation of its contract runs in a tenant. A nav item sets `staffOnly` or `inTenant` to decide for itself. See [the admin docs](admin.md#organizations).

## Not yet

- **Labels in the admin.** The screens say organization, whatever `labels` says.
- **An organization's own domain.** Its pages are at the app's address.
- **Changing a slug**, which needs the old one to keep leading to the organization.
- **Jobs and listeners in a tenant.** They run outside one, so they can't use tenant models yet.
- **Personal organizations** for every new account, and nested ones such as workspaces inside a company.
