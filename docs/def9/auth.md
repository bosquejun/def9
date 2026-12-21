# Auth module

`@def9/auth` is the first official module and lives in `packages/modules/auth`. Its auth provider implements the core's `AuthProvider` interface. The provider delegates credential resolution to a strategy and permission checks to the app's grant lookup.

This page describes v0.1: password accounts with no email and no UI. Sections after [What ships today](#what-ships-today) describe the rest of the v0.1 design. See [Later](#later) for what comes after it.

## What ships today

Install the module with no options and it signs users in with cookie sessions stored in its own tables:

```ts
import auth, { basic, bearer, session } from "@def9/auth"
import { sqlite } from "@def9/sqlite"
import { defineConfig } from "def9"

export default defineConfig({
  database: sqlite({ filename: ".data/app.sqlite" }),
  modules: [auth(), feedback()],
  // or: auth({ strategies: [session(), bearer(), basic()] })
})
```

The module supplies the app's auth provider, so the config has no separate `auth` setting. Removing the module removes the provider, and the app then refuses to start while any operation still requires an authenticated caller. The module ships its own migrations, so it needs a migration-capable database. See the [account tests](../../packages/modules/auth/tests/accounts.test.ts) and the [sample config](../../apps/sample/src/def9.config.ts).

### Strategies

`strategies` lists how callers authenticate, tried in order. The first one that identifies a caller wins. Each kind may appear once. The default is `[session()]`.

| Strategy    | Reads                                          | Default lookup                                             | Lifetime                                                                                                              | Custom lookup                                                                        |
| ----------- | ---------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `session()` | the session cookie                             | `auth__sessions`, by the SHA-256 digest of the token       | `session({ ttlDays })`, default `DEF9_AUTH_SESSION_TTL_DAYS`, else 30                                                 | `session({ findSession(tokenHash) })` returns `{ user, roles, expiresAt }` or `null` |
| `bearer()`  | `Authorization: Bearer <token>`                | API keys from `createApiKey`, stored as SHA-256 digests    | `bearer({ ttlDays })`, the longest a key may last and the default for new ones: `DEF9_AUTH_API_KEY_TTL_DAYS`, else 90 | `bearer({ verify(token) })` returns the user or `null`                               |
| `basic()`   | `Authorization: Basic <base64 email:password>` | a user's email and password hash, checked on every request | none: nothing is stored                                                                                               | `basic({ verify(username, password) })` returns the user or `null`                   |

`ttlDays` runs from 1 to 400 for both. A custom lookup returns a user shaped like the `User` entity, with an ID that has the `usr_` prefix. For a program, such as a client-credentials JWT, return `{ id, principal: "service" }`.

API keys are not JWTs. They are opaque random strings with a `def9_` prefix, so secret scanners can spot them, that carry no claims and are looked up on each request. Each one is revocable on its own and expires. A key belongs to the app and has its own [roles](#api-keys). To accept JWTs from your own identity provider, check them in `bearer({ verify })`.

Each operation needs the strategy that uses what it creates:

- **Without `session()`**, `signUp` creates the account without signing in, and `signIn` returns `403 SESSIONS_DISABLED`, even for a wrong password.
- **Without `bearer()`**, `createApiKey` returns `403 API_KEYS_DISABLED`, so nobody holds a key the app won't accept. `auth({ provider })` replaces the strategies with any `AuthProvider`.

### Other options

These apply to accounts, whichever strategies are installed. Each setting except `hasPermission` can also come from an [environment variable](environment.md). A value in the config wins.

| Option                              | Default                                    | Meaning                                                                                                                                                                                                                                   |
| ----------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `signUp`                            | `DEF9_AUTH_ALLOW_SIGN_UP`, else `true`     | Whether `signUp` creates accounts.                                                                                                                                                                                                        |
| `passwords.minLength`               | `DEF9_AUTH_PASSWORD_MIN_LENGTH`, else `10` | Shortest password `signUp` accepts, from 8 to 128. Existing passwords keep working when it rises. The maximum password length is 128.                                                                                                     |
| `pepper`                            | `DEF9_AUTH_PEPPER`                         | A server-side secret mixed into password hashes. See [Pepper](#pepper).                                                                                                                                                                   |
| `hasPermission(userId, permission)` | none                                       | Checks a qualified permission such as `report:read` in place of the stored [roles](#roles-and-permissions). Setting it also turns off [first-admin setup](#first-start-system-admin-setup). `asSystem()` calls pass the user ID `system`. |
| `setupToken`                        | `DEF9_AUTH_SETUP_TOKEN`, else generated    | The token `completeSetup` expects, at least 32 characters. Def9 logs a generated token and never a configured one.                                                                                                                        |

```ts
auth({
  signUp: false,
  passwords: { minLength: 12 },
  strategies: [session({ ttlDays: 7 }), bearer({ ttlDays: 30 })],
})
```

### Sign-in limits

Wrong passwords are limited three ways. `signIn` and `basic()` share the counts.

| `auth({ signInLimits })` | Default                      | Counts wrong passwords             |
| ------------------------ | ---------------------------- | ---------------------------------- |
| `emailAndIp`             | `{ max: 10, window: '15m' }` | for one email from one IP address  |
| `ip`                     | `{ max: 50, window: '15m' }` | from one IP address, for any email |
| `email`                  | `{ max: 100, window: '1h' }` | for one email, from any IP address |

- **Over a limit**, sign-in answers `429 RATE_LIMITED` without checking the password, and the same way for an email nobody has.
- **Right passwords don't count**, and clear the first counter.
- **Existing sessions and API keys keep working** while sign-in is limited.
- **Keep `email` high.** Reaching it refuses the owner too. Someone blocked by the first two limits can't add to it, so it takes several addresses to reach.
- **`basic()` checks the password on every request**, so more than 10 simultaneous requests for one email can be refused. Use API keys for scripts.

`signUp` allows 20 requests an hour from one IP address. `completeSetup` and `resetPassword` allow 10 in 15 minutes. Change these with [`security.rateLimit.operations`](security.md#in-the-app). `changePassword` allows 10 wrong passwords in 15 minutes for each user.

Limits by IP address need the real address, so set [`trustProxy`](security.md#behind-a-proxy) behind a proxy.

### Operations

All paths are under `/api/v1/auth`.

| Operation      | Route                   | Auth                  | Result                                                                                                                                                                                                                                                                |
| -------------- | ----------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getSession`   | `GET /session`          | authenticated         | `{ user, roles }` for the caller. An anonymous caller gets `401 UNAUTHENTICATED`.                                                                                                                                                                                     |
| `signUp`       | `POST /sign-up`         | public                | Creates the account. With `session()`, also starts a session and sets the cookie. Errors: `EMAIL_TAKEN`, `WEAK_PASSWORD`, `SIGN_UP_DISABLED`.                                                                                                                         |
| `signIn`       | `POST /sign-in`         | public                | Starts a session and sets the cookie. Errors: `INVALID_CREDENTIALS`, the same for an unknown email and a wrong password; `SESSIONS_DISABLED` without `session()`.                                                                                                     |
| `signOut`      | `POST /sign-out`        | authenticated         | Deletes the current cookie session, clears the cookie and returns `{ success: true }`                                                                                                                                                                                 |
| `listSessions` | `GET /sessions`         | authenticated         | Your own unexpired sessions as `{ id, current, ip, userAgent, lastSeenAt, createdAt, expiresAt }`, most recently used first. `current` marks the one the request came with. See [Sessions](#sessions). |
| `revokeSession` | `DELETE /sessions/{id}` | authenticated        | Ends one of your own sessions and returns `{ id }`. Ending the current one also clears the cookie. Another user's session answers like a missing one. Error: `SESSION_NOT_FOUND`. |
| `revokeOtherSessions` | `POST /sessions/revoke-others` | authenticated | Ends every session of yours except the current one and returns `{ revoked }`, the number ended. |
| `listApiKeys`  | `GET /api-keys`         | `auth:apiKeys.manage` | Every API key of the app as `{ id, name, roles, createdBy, createdAt, expiresAt }`, newest first and paginated. Never includes the keys themselves.                                                                                                                   |
| `createApiKey` | `POST /api-keys`        | `auth:apiKeys.manage` | Takes `{ name, roleIds?, expiresInDays? }` and returns the fields above with `key`, which appears only in this response. See [API keys](#api-keys). Errors: `API_KEY_TTL_TOO_LONG` with `details.maxDays`, `API_KEYS_DISABLED`, `ROLE_NOT_FOUND`, `ROLE_NOT_ALLOWED`. |
| `revokeApiKey` | `POST /api-keys/revoke` | `auth:apiKeys.manage` | Takes `{ id }`, deletes the key and returns `{ success: true }`. Error: `API_KEY_NOT_FOUND`.                                                                                                                                                                          |

| `completeSetup` | `POST /setup` | public | Creates the first system admin and signs them in. See [First start](#first-start-system-admin-setup). Errors: `INVALID_TOKEN`, `SETUP_DONE`, `EMAIL_TAKEN`, `WEAK_PASSWORD`. |
| `changePassword` | `POST /change-password` | authenticated | Takes `{ currentPassword, newPassword }`, ends the caller's other sessions and returns `{ success: true }`. Errors: `WRONG_PASSWORD`, `WEAK_PASSWORD`, `USER_NOT_FOUND` for a caller without an account in this module. |
| `createResetToken` | `POST /password-resets` | `auth:users.update` | Takes `{ userId }` and returns `{ token, expiresAt }`. See [Password resets](#password-resets). Errors: `USER_NOT_FOUND`, `RESET_NOT_ALLOWED`. |
| `resetPassword` | `POST /reset-password` | public | Takes `{ token, password }` and ends all of the user's sessions. With `session()`, also starts a new one. Errors: `INVALID_TOKEN`, `WEAK_PASSWORD`. |

Emails are compared in lowercase. `roles` holds the names of the user's roles. A user without a name has `name: null`. Until the first system admin exists, `signUp` and `signIn` return `403 SETUP_REQUIRED`.

### Roles and permissions

A user holds roles, and a role grants permissions. A permission check passes only if one of the user's roles grants it. Every operation below needs `auth:roles.manage`, except `listRoleChoices`, which any signed-in caller may use, and `users`, whose operations need the matching `auth:users.*` permission. Users have their own REST base, `/api/v1/users`. Roles are under `/api/v1/auth/roles`.

| Operation            | Route                                                     | Result                                                                                                                                                                                                                              |
| -------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`              | `/users`, `/users/{id}`, `/users/get-many`                | [Resource](contract.md#resources): list, get, getMany, update and remove. `update` changes the name only. Removing someone needs every permission they have, or `auth:roles.manage`. Removing the last system admin is `FORBIDDEN`. |
| `roles`              | `/auth/roles`, `/auth/roles/{id}`, `/auth/roles/get-many` | Resource: list, get, getMany and remove. Removing a role withdraws it from everyone. The built-in role can't be removed.                                                                                                            |
| `createRole`         | `POST /auth/roles`                                        | Takes `{ name }`. Error: `ROLE_NAME_TAKEN`.                                                                                                                                                                                         |
| `renameRole`         | `PATCH /auth/roles/{id}`                                  | Errors: `ROLE_NAME_TAKEN`, `ROLE_NOT_FOUND`, `ROLE_PROTECTED`                                                                                                                                                                       |
| `listRoleNames`      | `GET /auth/roles/names`                                   | Every role's ID and name, by name. |
| `listRoleChoices`    | `GET /auth/roles/choices`                                 | The roles you may give, as `{ id, name, grantable }`. Needs only a signed-in caller. Takes `ids` to also name roles you know the IDs of. Counts roles held in a tenant. |
| `listPermissions`    | `GET /auth/roles/permissions`                             | Every permission the installed modules declare, with its description                                                                                                                                                                |
| `getRolePermissions` | `GET /auth/roles/permissions/{id}`                        | `{ id, permissions }`                                                                                                                                                                                                               |
| `setRolePermissions` | `PUT /auth/roles/permissions/{id}`                        | Replaces everything the role grants. Errors: `UNKNOWN_PERMISSION`, `ROLE_NOT_FOUND`, `ROLE_PROTECTED`.                                                                                                                              |
| `listRoleMembers`    | `GET /auth/roles/members/{id}`                            | The users who hold the role with this ID, as `{ id, email, name, assignedAt }`, most recently given first and paginated. Error: `ROLE_NOT_FOUND`.                                                                                   |
| `listUserRoles`      | `GET /auth/roles/assignments/{id}`                        | The roles of the user with this ID                                                                                                                                                                                                  |
| `assignRole`         | `POST /auth/roles/assignments`                            | Takes `{ userId, roleId }`. Assigning twice is harmless.                                                                                                                                                                            |
| `removeRole`         | `POST /auth/roles/assignments/remove`                     | Takes `{ userId, roleId }`. Error: `LAST_SYSTEM_ADMIN`.                                                                                                                                                                             |

Anyone with `auth:roles.manage` can grant themselves every other permission, so treat it as full admin access. Grants are read on each check, so a change applies to the next request. The system actor of `app.api(module).asSystem(reason)` runs with the current grants of `system_admin`.

### API keys

An API key lets another program call the app. It is a caller of its own, not a stand-in for the user who created it:

```ts
const { data } = await app
  .api(auth)
  .asSystem("set up CI")
  .createApiKey({
    name: "CI",
    roleIds: [reader.id],
    expiresInDays: 30,
  })
// Authorization: Bearer <data.key>
```

- **It has the permissions of its roles and no others.** The roles are the same ones users hold. Without any, a key reaches public operations and those that only need a signed-in caller. Changing what a role grants applies to its keys on their next request. To give a key other roles, create a new one.
- **Nobody can create a key with more access than they have.** The creator needs every permission the roles grant, or `auth:roles.manage`. With your own `hasPermission`, Def9 can't compare permissions and skips this check, and your function receives the key's ID.
- **Handlers see a service.** `actor` is `{ kind: 'service', id }`, and `authUser` is `{ id, principal: 'service', name, roles }` with a `key_` ID. Records a key creates through `ownedBy` belong to the key, so don't point an owner column at `auth__users` with a foreign key if keys may write to it.
- **It can't act on accounts or keys.** `getSession`, `signOut`, the session operations, `changePassword`, `createResetToken` and the key operations answer `SIGN_IN_REQUIRED`, whatever the key's roles. A stolen key therefore can't replace itself, and revoking it ends the access. The exception is a key with `auth:roles.manage`, which can make any account an admin, so avoid giving it to one.
- **It outlives its creator.** Removing a user leaves the keys they made. `listApiKeys` shows who created each.

Migration `0006_app_api_keys` deletes keys made before they had roles of their own. Create new ones.

### Password resets

There's no email yet, so an admin starts each reset:

1. A caller with `auth:users.update` calls `createResetToken` for a user and gets a token valid for an hour.
2. They pass it to the user, for example in a link to the app's own reset page. Def9 ships no page for it.
3. The user calls `resetPassword` with the token and a new password.

- **A reset can't raise anyone's access.** Whoever holds the token can take over the account, so the issuer must hold every permission the user has, or `auth:roles.manage`. This is checked when the token is issued and again when it is used.
- **With your own `hasPermission`**, Def9 can't compare permissions. Anyone you grant `auth:users.update` can then reset any user's password, admins included.
- **A token works once.** Only its digest is stored. Issuing another replaces it, and changing the password withdraws it.
- **API keys aren't affected.** If an account that could manage keys may be compromised, check `listApiKeys` for keys it created and revoke them.
- **If the only system admin forgets their password**, server code can issue the token: `app.api(auth).asSystem("recover admin").createResetToken({ userId })`.

See the [password reset tests](../../packages/modules/auth/tests/password-resets.test.ts).

### Users, profiles and identities

- **`User`** is the stored sign-in record: an email, a name and a password hash, with roles linked to it.
- **`authUser`** is the caller making the current request, in handlers and policies: a signed-in user, or a service with `principal: 'service'`, such as an [API key](#api-keys). A custom lookup can return any caller.
- **A profile** (avatar, bio, preferences) belongs in its own module, with its own table linked by user ID. Give it a base path other than `/users`, which the auth module serves.
- **Identities** are the planned links from a user to other ways of signing in, such as Google.

### Storage

```
auth__users     id (usr_), email (unique), name?, passwordHash?, createdAt, updatedAt
auth__sessions  id (ses_), tokenHash = sha256(token) (unique), userId → users (cascade), ip?, userAgent?, lastSeenAt, expiresAt, createdAt
auth__api_keys  id (key_), name, createdBy, keyHash (unique), expiresAt, createdAt
auth__api_key_roles     id = keyId:roleId, keyId → api_keys (cascade), roleId → roles (cascade), createdAt
auth__roles     id (rol_), name (unique), createdAt, updatedAt
auth__permissions       name, firstSeenAt
auth__role_permissions  id = roleId:permission, roleId → roles (cascade), permission
auth__user_roles        id = userId:roleId, userId → users (cascade), roleId → roles (cascade), createdAt
auth__setup             one row while setup is pending: tokenHash, expiresAt?
auth__password_resets   id = userId → users (cascade), tokenHash (unique), issuedBy, expiresAt
```

The tables are module-owned: `defineModule({ migrations })` loads them, and Def9 records them in the `def9_module_auth_migrations` ledger, separate from the app's migrations.

### Secrets

- **Session tokens** are 32 random bytes in base64url. Only their SHA-256 digest is stored, so a leaked database doesn't hand out live sessions. An expired session is deleted when it is next presented.
- **API keys** are `def9_` followed by 32 random bytes in base64url. The prefix lets secret scanners recognize them. Only the digest is stored.
- **Passwords** are hashed with Node's scrypt using OWASP's N=2^15, r=8, p=3 profile and a random salt. Hashes are stored as `scrypt$N$r$p$salt$key`, or `scrypt@<pepperId>$…` with a pepper, so the pepper and parameters can change later. A correct sign-in rehashes a password whose hash uses an older pepper or cost. Sign-in with an unknown email still runs a hash against a dummy value, so response time doesn't reveal which accounts exist.
- **Not yet built:** sliding session expiry, and listing your own sessions.

### Pepper

A pepper is optional. It belongs to `auth()`, not to a strategy, because it is part of how the module stores passwords: sign-up, sign-in and the default `basic()` check all use it. A strategy with its own `verify` never reads the module's password hashes, so a pepper doesn't apply to it.

```ts
auth({ pepper: { id: "2026-12", secret: process.env.AUTH_PEPPER } })
// rotate: auth({ pepper: { id: '2027-06', secret: next, previous: { '2026-12': current } } })
```

Without the option, the module reads `DEF9_AUTH_PEPPER` and uses `DEF9_AUTH_PEPPER_ID` as its ID, defaulting to `1`. A secret must be at least 32 characters, for example from `openssl rand -base64 32`. An invalid value stops the app at startup.

With a pepper, scrypt hashes an HMAC-SHA256 of the password keyed by the secret, and the hash records the pepper's ID. A leaked database alone then can't be cracked offline. Existing hashes keep working when a pepper is first added or rotated, and each one moves to the current pepper at that user's next sign-in. Keep a retired pepper in `previous` until no hash uses it. A hash whose pepper is missing from the config fails that sign-in with `500 INTERNAL` rather than a wrong-password answer, and the REST adapter reports the message naming the missing pepper ID to the app logger or the configured `onError` reporter, and losing a pepper locks out every user whose hash uses it. Store it like any other production secret.

### The session cookie

Handlers set and clear the cookie through the core's [session effect](#signing-in-without-touching-http). The cookie is always `__Host-def9_session` with `Secure` by default, even when a proxy terminates HTTPS and the app sees plain HTTP. Only the `__Host-` cookie is read, so a sibling subdomain can't plant a session. Chrome and Firefox accept it on `http://localhost`. For a browser that doesn't, such as Safari, set `DEF9_SECURE_COOKIES=false` in development: plain-HTTP requests then use `def9_session` without `Secure`, while HTTPS requests stay secure. See [environment variables](environment.md). Both carry `HttpOnly`, `SameSite=Lax` and `Path=/`, and a cookie name sent twice is ignored. REST responses served with an auth provider use `Cache-Control: no-store`.

An operation that omits `auth`, or sets `auth: 'authenticated'`, accepts any caller a strategy identifies from a secret credential: a session cookie, a bearer token or Basic credentials. A publishable key, which ships in browser code, identifies an app rather than a caller, so it never makes a request authenticated. Operations that only need it stay `auth: 'public'`. See the [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet).

Ending every session at once and listing your own sessions are upcoming. The sections below describe the v0.1 design.

## Scope of v0.1

- Sign-up, sign-in, sign-out and "sign out everywhere"
- Opaque cookie sessions with sliding expiry, a list of your own sessions, and revoking any of them
- Changing your password
- Admin-initiated password resets
- Roles and permissions, with a built-in `system_admin` role
- A one-time setup link that creates the first system admin account
- Headless only: no pages or widgets

## Models

```
users            id, email (unique, lowercased), name?, createdAt, updatedAt
                 + passwordHash (server-only, added in the model)
sessions         id (ses_), tokenHash (unique), userId → users (cascade), ip?, userAgent?, lastSeenAt, expiresAt, createdAt
identities       id, userId → users (cascade), provider, providerUserId      unique (provider, providerUserId)
password_resets  id = userId → users (cascade), tokenHash, issuedBy, expiresAt
roles            id, name (unique)                                           'system_admin' is built in, with a fixed ID
permissions      name (unique), firstSeenAt                                  registry of every permission ever seen
role_permissions roleId → roles (cascade), permission                        unique (roleId, permission)
user_roles       userId → users (cascade), roleId → roles (cascade)          unique (userId, roleId)
```

- `passwordHash` is added with `.extend()` in the model, so it never exists in the contract and can't reach an output schema.
- `identities` has one `local` row per user in v0.1. It exists now so delegated strategies (OIDC, Clerk) can be added later without a breaking migration.
- `password_resets` holds at most one pending reset per user. Email verification gets its own storage once email exists.

## Contract

### Operations

| Operation                  | Auth           | Notes                                                                                                           |
| -------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------- |
| `getSession`               | authenticated  | `{ user, roles }`. Anonymous callers get `401 UNAUTHENTICATED`.                                                 |
| `signUp`                   | public         | Creates the user and signs them in. Refused when `signUp` is off.                                               |
| `signIn`                   | public         | Signs the user in                                                                                               |
| `signOut`                  | user           | Ends the current session                                                                                        |
| `signOutEverywhere`        | user           | Ends every session of the current user                                                                          |
| `listSessions`             | user           | Your own sessions only                                                                                          |
| `revokeSession`            | user           | Your own sessions only; another user's session answers `SESSION_NOT_FOUND`                                      |
| `revokeOtherSessions`      | user           | Ends every session but the current one                                                                          |
| `changePassword`           | user           | Needs the current password; ends your other sessions                                                            |
| `createResetToken`         | `users.update` | Returns a single-use token, valid for one hour, for the admin to pass on                                        |
| `resetPassword`            | public         | Takes the token and a new password; ends every session of that user                                             |
| `completeSetup`            | public         | Takes the setup token, email and password; creates the first user as `system_admin` and signs them in           |
| `users`                    | `users` group  | Resource: list, get, getMany, update, remove                                                                    |
| `roles`                    | `roles.manage` | Resource: list, get, getMany, remove. Custom operations create and rename. See [Roles](#roles-and-permissions). |
| `assignRole`, `removeRole` | `roles.manage` |                                                                                                                 |

### Permissions

```ts
const { create: _, ...users } = crud("users")

export const permissions = definePermissions({
  users,
  roles: {
    manage: {
      description:
        "Create roles, edit their permissions and assign them to users",
    },
  },
})
```

### Errors

| Code                   | Status | When                                                                                              |
| ---------------------- | ------ | ------------------------------------------------------------------------------------------------- |
| `INVALID_CREDENTIALS`  | 401    | Wrong email or password. Never says which one.                                                    |
| `EMAIL_TAKEN`          | 409    | Sign-up with an email that already exists                                                         |
| `WEAK_PASSWORD`        | 400    | Shorter than `passwords.minLength` or longer than 128 characters                                  |
| `INVALID_TOKEN`        | 400    | A reset or setup token that's unknown, used or expired                                            |
| `WRONG_PASSWORD`       | 400    | `changePassword` with the wrong current password. Not a 401, since the caller is still signed in. |
| `RESET_NOT_ALLOWED`    | 403    | `createResetToken` for a user with permissions the caller lacks                                   |
| `SIGN_UP_DISABLED`     | 403    | `signUp` is off                                                                                   |
| `SESSIONS_DISABLED`    | 403    | `signIn` without the `session()` strategy                                                         |
| `API_KEYS_DISABLED`    | 403    | `createApiKey` without `bearer()`, or with `bearer({ verify })`, which replaces the key lookup    |
| `API_KEY_TTL_TOO_LONG` | 400    | `expiresInDays` beyond `bearer({ ttlDays })`                                                      |
| `SIGN_IN_REQUIRED`     | 403    | An API key or other service calls an account or key operation                                     |
| `ROLE_NOT_ALLOWED`     | 403    | `createApiKey` with a role that grants permissions the caller lacks                               |
| `SETUP_REQUIRED`       | 403    | Sign-up or sign-in before the first system admin exists                                           |
| `SETUP_DONE`           | 404    | The setup route after a system admin exists                                                       |

### Config

See [Other options](#other-options) and [Strategies](#strategies). Lifetimes belong to the strategy they limit, and account rules to `auth()`.

## Signing in without touching HTTP

Handlers are transport-free, but signing in has to set a cookie. The core provides a transport-neutral **session effect**:

```ts
session.set(token, { expiresAt }) // after signUp, signIn, resetPassword
session.clear() // after signOut
session.token // the token the caller's cookie carried
```

A successful invocation reports the change as `result.session`: the token and expiry to set, or `null` to clear. The HTTP adapter turns it into a `Set-Cookie` header. The MCP adapter ignores it, because agents use tokens. A change made by an operation called through `ctx.api()` carries over to the calling operation.

## Sessions

- **Token:** 32 random bytes, base64url. Only its SHA-256 hash is stored, so a leaked database doesn't hand out live sessions.
- **Cookie:** `__Host-def9_session` with `httpOnly`, `Secure`, `SameSite=Lax` and `Path=/`. Development over plain HTTP can opt out with `DEF9_SECURE_COOKIES=false` for browsers, such as Safari, that won't set Secure cookies on `http://localhost`.
- **Expiry:** `session({ ttlDays })` from sign-in. Using a session doesn't extend it, because sliding expiry is [not built yet](#secrets).
- **Ending sessions:** signing out deletes one row. Changing or resetting a password deletes the user's other sessions or all of them. Removing a user cascades to their sessions.
- **Listing your sessions:** each session has a public `ses_` ID, separate from its token hash, which never leaves the server. It records the IP address and `User-Agent` it was started from, and `lastSeenAt`, which a request updates at most every 5 minutes, so most requests only read. `listSessions`, `revokeSession` and `revokeOtherSessions` work on your own sessions only. The admin shows them under Settings → Sessions. A custom `session({ findSession })` lookup keeps sessions elsewhere, so these operations see only the module's own table.
- **Migration `0007_session_details`** rebuilds `auth__sessions` with those columns. Existing sessions keep working: each gets a new ID, with `lastSeenAt` set to when it started and no IP address or browser.
- **CSRF** is covered by the core: mutations only accept `application/json` bodies and pass an [origin check](security.md#origins), and queries have no side effects.

## Passwords

- **`hasher` interface:** `hash`, `verify` and `needsRehash`. Today's hashes use Node's scrypt (see [Secrets](#secrets)). A WASM argon2id hasher with OWASP parameters (19 MiB memory, 2 iterations, 1 lane) would also run outside Node.
- **Rehash on sign-in:** when parameters change, old hashes are upgraded the next time the user signs in.
- **Length 10 to 128 by default.** The upper cap stops very long inputs from being used to tie up the server.
- **Equal timing:** sign-in with an unknown email still runs a verify against a dummy hash, so response time doesn't reveal which accounts exist.
- **Rate limits:** sign-in is limited per IP and per email. See [Sign-in limits](#sign-in-limits).

## First start: system admin setup

### The `system_admin` role

- **Built in**, created by auth's first migration.
- **A normal role with seeded grants.** It goes through the same checks as every other role: there is no bypass anywhere. Its power comes only from the grant rows auth seeds for it.
- **Seeded once per permission.** Auth keeps a `permissions` registry (`name, firstSeenAt`). On startup, any permission it has never seen before is recorded and granted to `system_admin` once. A grant a system admin later removes on purpose stays removed.
- **Can't be deleted or renamed**, always keeps `auth:roles.manage`, and `admin:access` when the admin is installed, and the last user holding it can't lose it. Apps create their own editable roles (an "editor", say) next to it.

### The setup flow

1. **On each start without a system admin**, auth stores the digest of a setup token and logs how to use it. A generated token appears in the log and lasts an hour.
2. **`POST /api/v1/auth/setup`** takes the token with an email, a password and an optional name. It creates the user, grants `system_admin` and signs them in through the session effect:
   ```sh
   curl http://127.0.0.1:39490/api/v1/auth/setup -H 'content-type: application/json' \
     -d '{"token":"…","email":"you@example.com","password":"…"}'
   ```
3. **After that, the operation answers `SETUP_DONE` (404).**

An app that already had users before roles existed goes through setup too. Sending an existing account's email and password promotes that account.

A setup page is planned: a plain HTML form served as a raw route, with a link in the log. It waits for raw routes in the core.

### Safety

- **Nobody can register before the owner does.** `signUp` and `signIn` return `SETUP_REQUIRED` until setup is done. Existing sessions and API keys keep working.
- **The token is single-use.** Only its hash is stored, and every start without a system admin replaces it. If several instances share a database, the last one to start holds the valid token.
- **Logs can be shared**, so production can set the token instead. With `DEF9_AUTH_SETUP_TOKEN` in the environment, auth uses it without logging it, and it stays valid until setup is done.
- **A wrong token reveals nothing else.** The token is checked before the email and password.

## The auth provider

The provider exposes the core's three hooks. The local strategy implements credential resolution.

```ts
resolve(credentials) // delegates to the strategy
hasPermission(user, name) // checks grants by user ID
canGrantRoles(user, roles, scope) // whether the user may give these roles to someone
```

A permission passes only if one of the user's roles has a grant row for it. This also applies to `system_admin`.

## Later

- **With email, once a provider is chosen:** auth declares a `sendEmail` [extension point](composition.md#extension-points-and-bindings), and the email module fills it. That enables email verification (`requireEmailVerification`, a `verify` token purpose) and self-service password reset (`requestPasswordReset`, which always answers OK so it never reveals whether an account exists). Requiring verification without a bound `sendEmail` stops the app at startup.
- **Agent tokens:** opaque, hashed, scoped tokens for MCP.
- **Strategies:** a generic OIDC strategy (Auth0, Okta, Keycloak, Cognito), a Clerk preset, and Auth.js once a Next.js integration exists.
- **UI:** sign-up and reset pages, and admin screens for users. The admin already has sign-in, a password page, a sessions page, and [role screens](admin.md#settings-pages) that also give roles to people.
- **More:** magic links and two-factor authentication.
