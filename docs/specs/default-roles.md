# Default roles

Design decision accepted and built on 29 December 2026.

Auth gets two more built-in roles next to `system_admin`. `public` says what visitors may do, and `authenticated` what everyone signed in may do. Whoever manages roles edits both in the admin, without a code change. Everyone also gets `/api/v1/users/me` for their own account, whatever their roles.

## How roles and access levels fit together

An operation's `auth` stays as it is: `"public"`, `"authenticated"` or a permission. The roles only matter for operations that need a permission.

| Caller                      | Can always call                  | Plus what these roles grant                           |
| --------------------------- | -------------------------------- | ----------------------------------------------------- |
| Visitor, not signed in      | `"public"` operations            | `public`                                              |
| Signed-in person            | `"public"` and `"authenticated"` | `public`, `authenticated` and the roles they're given |
| API key, or another service | `"public"` and `"authenticated"` | `public` and the roles it's given                     |
| System actor                | `"public"` and `"authenticated"` | `public` and `system_admin`                           |

- **Signing in never takes access away.** That's why `public` also counts for signed-in people and for keys. Anyone could make the same call without credentials.
- **Everyone signed in has at least one role,** from the moment they sign up. Def9 adds `authenticated` itself instead of storing it on the account, so every way to create an account is covered, existing accounts need no migration, and nobody can lose it. An admin can't take it away from one person.
- **An API key doesn't get `authenticated`.** Otherwise, adding a permission to that role would widen every existing key.
- **People from `bearer({ verify })` get `authenticated`,** though Def9 stores no account for them. A caller that `verify` returns with `principal: "service"` doesn't.

## The roles

|                                          | `public`                              | `authenticated`                       |
| ---------------------------------------- | ------------------------------------- | ------------------------------------- |
| Grants at first                          | Nothing                               | Nothing                               |
| New permissions                          | Never added by themselves             | Never added by themselves             |
| Can grant                                | Permissions marked for visitors       | Any, except those below               |
| Can never grant                          | Anything of the auth or admin modules | Anything of the auth or admin modules |
| Rename, remove, assign, or give to a key | Refused                               | Refused                               |

The auth and admin modules' permissions manage roles, accounts and API keys, or open the admin. The server refuses them with `ROLE_PROTECTED`, so hiding them in the admin isn't the only guard.

Both roles have fixed IDs and are added at startup, like `Owner`. An app may already have a role called `public` or `authenticated`. That role keeps its name, its holders and its permissions, and the built-in one is called "Public (built in)" or "Authenticated (built in)". Everything finds the built-in ones by ID.

## Permissions for visitors

A module marks a permission as safe for visitors in its contract:

```ts
export const permissions = definePermissions({
  items: {
    list: { description: "List items", visitors: true },
    remove: { description: "Remove items" },
  },
})
```

The mark lets an admin open the operations behind it. It opens nothing by itself.

Code behind a permission can count on a caller today, because `authUser` and `actor` are never `null` there. So the mark changes what the core checks and what TypeScript says:

- **Types:** in the handlers, policies and additions of an operation that needs a marked permission, `authUser` and `actor` can be `null`, as for `"public"`. The mark therefore has to be part of the `Permission` type.
- **Refused in the contract:** a marked permission can't protect an `idempotent` mutation, or `create` on a resource with `ownedBy`. Both need a caller to store. `"public"` has the same limits.
- **Checked on each call:** the core looks at the mark before it asks for the role's permissions. If a module's next version removes the mark, an old grant stops working for visitors.
- **Refusals:** a visitor without access still gets `401 UNAUTHENTICATED`, never `403`, so a sign-in page can follow.

Marking a permission in a published module changes its handler types, and can break an extension that adds to those operations. Say so in the changeset.

No module that Def9 ships marks a permission at first. `public` has nothing to grant until an app's own module, or a later release, marks one.

## Organizations

Neither role counts inside an organization, where only the roles someone holds there do. A visitor can't act in one at all.

- An operation that needs an organization answers a visitor with `401`, even when the request names one. The answer is the same whether or not that organization exists.
- An operation with `tenant: "optional"` can be open to visitors outside organizations.
- Permissions with `scope: "app"` are always checked app-wide, so `authenticated` can grant them.
- Organizations don't see these roles or offer them to members.
- In an app without organizations, both roles count everywhere.

## Your own account

| Operation  | Route                    | Does                                           |
| ---------- | ------------------------ | ---------------------------------------------- |
| `getMe`    | `GET /api/v1/users/me`   | Returns the caller's own `User`                |
| `updateMe` | `PATCH /api/v1/users/me` | Changes the caller's `name`, never their email |

Both are `"authenticated"`, so no role can take them away. They take no user ID, so nobody can reach another account through them. API keys, and people Def9 stores no account for, get `SIGN_IN_REQUIRED`. `PATCH /api/v1/users/{id}` still needs `auth:users.update`.

## Where the roles show

A person's `authenticated` role is listed with the roles they were given, so nobody looks like they have none:

- **`getSession` and `authUser.roles`** include its name for every signed-in person, also when an app looks up sessions or tokens itself. For an API key they don't.
- **`listUserRoles`** includes it, and the user's page in the admin shows it as "Everyone signed in", without a Remove button. `removeRole` refuses it with `ROLE_PROTECTED`.
- **`public` is never listed** as someone's role, because it isn't about who they are.

Existing responses gain one role name. The changeset has to say so, for apps that compare the whole list or treat an empty one as "no access".

## Changes by package

| Where                | Change                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@def9/core`         | `visitors` in `definePermissions()`, its types and contract checks. The [runner](../../packages/def9/src/server/runner.ts) asks about visitors before it refuses a call without a caller. The auth provider contract gets an optional `visitorsMay(permission)`. A provider without it allows visitors nothing.                                                                      |
| `@def9/auth`         | The two roles, added at startup in [`grants.ts`](../../packages/modules/auth/src/server/roles/grants.ts). The [role lookup](../../packages/modules/auth/src/server/roles/service.ts) counts them, for which it has to know whether a caller is a service. `listPermissions` returns `visitors`. `getMe` and `updateMe`.                                                              |
| Admin's role screens | Both roles come after `system_admin`, marked "Built in". They show "Everyone" and "Everyone signed in" instead of a member count, and have no People tab. Their permission list leaves out what they can't grant, and `public` says so when no module has marked anything. They aren't offered where roles are given to users or keys. A user's page lists `authenticated` as fixed. |
| `@def9/http`         | The API reference says when a permission can be open to visitors.                                                                                                                                                                                                                                                                                                                    |
| Docs                 | The auth page, the contract page and [auth.md](../def9/auth.md).                                                                                                                                                                                                                                                                                                                     |

Two existing rules need care:

- **Taking over or removing an account** needs every permission that account has. Leave `authenticated` out of that comparison, since everyone signed in has it. Otherwise an API key with `auth:users.remove` stops working as soon as the role grants something.
- **An app with its own `hasPermission`** answers every check itself, so neither role does anything there, like every other stored role. The same goes for an app with its own `provider`.

## Left out

- Taking `authenticated` away from one person, or a role that new accounts start with and later lose, such as one for people waiting for approval. An app can build that with a role of its own.
- Setting what the roles grant in `def9.config.ts`. The admin and the API do it.
- A default role for new members of an organization.
- Removing your own account, or changing your own email address, which needs [email](../def9/roadmap.md).
- A field for your own name in the admin.

## Evidence required

1. An app upgraded from the current release, with users, roles and keys, answers every route as before, except that people's lists of roles gain `authenticated`. This holds on SQLite and Postgres, and when the app has its own `public` and `authenticated` roles.
2. A visitor calls an operation once `public` grants its permission, and gets `401` before that and after the grant or the mark is removed.
3. Granting a permission to `authenticated` opens it on the next request for existing and new accounts, but not for keys or visitors.
4. Whatever `public` allows a visitor, a signed-in person and a key can do too.
5. The server refuses auth and admin permissions on both roles, unmarked permissions on `public`, and renaming, removing or assigning either.
6. With both roles granting a permission, someone outside an organization reaches none of its data, and a member gets nothing beyond their role there.
7. Someone who was given no roles reads and renames their own account and nobody else's. A key gets `SIGN_IN_REQUIRED`.
8. An account made with a password, through Google or GitHub, with an invite or in first-admin setup lists `authenticated` at once. So does an account from before the upgrade. Removing it is refused.
9. A contract with a marked permission on an idempotent mutation, or on `create` with `ownedBy`, is refused. A handler that uses `authUser.id` behind a marked permission doesn't compile.

Checks 2 to 8 go in the [security suite](../../tests/security/tests), and the new routes in its [access list](../../tests/security/tests/access.test.ts).
