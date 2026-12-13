# Auth module

`@def9/auth` is the first official module. It implements the core's `AuthProvider` interface, owns users, sessions, roles and grants, and works on its own like every other module.

This page describes v0.1: a local strategy with no email and no UI. See [Later](#later) for what comes next.

## Scope of v0.1

- Sign-up, sign-in, sign-out and "sign out everywhere"
- Opaque cookie sessions with sliding expiry, a list of your own sessions, and revoking any of them
- Changing your password
- Admin-initiated password reset links
- Roles and permissions, with a built-in `system_admin` role
- A one-time setup link that creates the first system admin account
- Headless only: no pages or widgets

## Models

```
users            id, email (unique, lowercased), name?, createdAt, updatedAt
                 + passwordHash (server-only, added in the model)
sessions         id = sha256(token), userId → users (cascade), expiresAt, lastSeenAt, userAgent?, createdAt
identities       id, userId → users (cascade), provider, providerUserId      unique (provider, providerUserId)
tokens           id = sha256(token), userId → users (cascade), purpose: 'reset', expiresAt, usedAt?
roles            id, name (unique), builtIn                                  'system_admin' is built in
permissions      name (unique), firstSeenAt                                  registry of every permission ever seen
role_permissions roleId → roles (cascade), permission                        unique (roleId, permission)
user_roles       userId → users (cascade), roleId → roles (cascade)          unique (userId, roleId)
```

- `passwordHash` is added with `.extend()` in the model, so it never exists in the contract and can't reach an output schema.
- `identities` has one `local` row per user in v0.1. It exists now so delegated strategies (OIDC, Clerk) can be added later without a breaking migration.
- `tokens.purpose` only has `reset` in v0.1. `verify` joins it once email exists.

## Contract

### Operations

| Operation | Auth | Notes |
| --- | --- | --- |
| `getSession` | public | `{ user, roles }` or `null` |
| `signUp` | public | Creates the user and signs them in. Refused when `allowSignUp` is off. |
| `signIn` | public | Signs the user in |
| `signOut` | user | Ends the current session |
| `signOutEverywhere` | user | Ends every session of the current user |
| `listMySessions` | user | Scoped to your own sessions by policy |
| `revokeSession` | user | Scoped to your own sessions by policy |
| `changePassword` | user | Needs the current password; ends your other sessions |
| `createResetLink` | `users.update` | Returns a single-use link, valid for one hour, for the admin to pass on |
| `resetPassword` | public | Takes the token and a new password; ends every session of that user |
| `completeSetup` | public | Takes the setup token, email and password; creates the first user as `system_admin` and signs them in |
| `users` | `users` group | Resource: list, get, getMany, update, remove |
| `roles` | `roles.manage` | Resource: list, get, getMany, create, update, remove |
| `assignRole`, `removeRole` | `roles.manage` | |

### Permissions

```ts
definePermissions({
  users: crud('users'),
  roles: {
    manage: { description: 'Create roles, edit their permissions and assign them to users' },
  },
})
```

### Errors

| Code | Status | When |
| --- | --- | --- |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password. Never says which one. |
| `EMAIL_TAKEN` | 409 | Sign-up with an email that already exists |
| `WEAK_PASSWORD` | 400 | Shorter than `passwordMinLength` or longer than 128 characters |
| `INVALID_TOKEN` | 400 | A reset or setup token that's unknown, used or expired |
| `SIGN_UP_DISABLED` | 403 | `allowSignUp` is off |
| `SETUP_REQUIRED` | 403 | Sign-up or sign-in before the first system admin exists |
| `SETUP_DONE` | 404 | The setup route after a system admin exists |

### Config

```ts
config: z.object({
  allowSignUp: z.boolean().default(true),
  sessionTtlDays: z.number().int().default(30),
  passwordMinLength: z.number().int().min(8).default(10),
})
```

## Signing in without touching HTTP

Handlers are transport-free, but signing in has to set a cookie. The core provides a transport-neutral **session effect**:

```ts
ctx.session.set(token)   // after signUp, signIn, resetPassword
ctx.session.clear()      // after signOut
```

The HTTP adapter turns it into a `Set-Cookie` header. The MCP adapter ignores it, because agents use tokens.

## Sessions

- **Token:** 32 random bytes, base64url. Only its SHA-256 hash is stored, so a leaked database doesn't hand out live sessions.
- **Cookie:** `__Host-def9_session` with `httpOnly`, `Secure`, `SameSite=Lax` and `Path=/`. In dev over plain HTTP the `__Host-` prefix and `Secure` are dropped, because Safari won't set Secure cookies on `http://localhost`.
- **Expiry:** `sessionTtlDays` from the last renewal. A request on a session more than a day old pushes expiry forward, so each session is written at most once a day.
- **Ending sessions:** signing out deletes one row. Changing or resetting a password deletes the user's other sessions or all of them. Removing a user cascades to their sessions.
- **CSRF** is covered by the core: mutations only accept `application/json` and pass an `Origin` check, and queries have no side effects.

## Passwords

- **`hasher` interface:** `hash`, `verify` and `needsRehash`. The default is argon2id compiled to WASM, with OWASP parameters (19 MiB memory, 2 iterations, 1 lane), so it runs on every runtime.
- **Rehash on sign-in:** when parameters change, old hashes are upgraded the next time the user signs in.
- **Length 10 to 128 by default.** The upper cap stops very long inputs from being used to tie up the server.
- **Equal timing:** sign-in with an unknown email still runs a verify against a dummy hash, so response time doesn't reveal which accounts exist.
- **Rate limits:** sign-in is limited per IP and per email. In v0.1 counters live in memory on each instance; later they move to `ctx.storage` so several instances share them.

## Password reset in v0.1

There's no email yet, so resets are started by an admin:

1. An admin calls `createResetLink(userId)` and gets a single-use link, valid for one hour.
2. The admin passes it to the user however they like.
3. The user calls `resetPassword` with the token and a new password, which ends all their sessions.

The link is only ever returned to the admin, never to the person asking for a reset, so nobody can reset someone else's password.

## First start: system admin setup

### The `system_admin` role

- **Built in**, created by auth's first migration.
- **A normal role with seeded grants.** It goes through the same checks as every other role: there is no bypass anywhere. Its power comes only from the grant rows auth seeds for it.
- **Seeded once per permission.** Auth keeps a `permissions` registry (`name, firstSeenAt`). On startup, any permission it has never seen before is recorded and granted to `system_admin` once. A grant a system admin later removes on purpose stays removed.
- **Can't be deleted or renamed**, and the last user holding it can't lose it. Apps create their own editable roles (an "editor", say) next to it.

### The setup flow

1. **On first start**, while no user holds `system_admin`, auth generates a setup token and prints a link:
   ```
   def9 auth: set up your system admin account (link valid 1 hour):
   http://localhost:3000/api/v1/auth/setup?token=…
   ```
   In dev (`def9 dev`), the link also opens in the browser. In production it's only printed, since servers have no browser.
2. **The link opens a minimal setup page**: a plain HTML form (email, password, optional name) served by auth as a raw route. It's the one piece of HTML auth ships in v0.1, so a headless app can still be set up.
3. **Submitting it calls `completeSetup`**, which creates the user with a `local` identity, grants `system_admin` and signs them in through the session effect.
4. **After that, the setup route answers `SETUP_DONE` (404) forever.**

### Safety

- **Nothing else works before setup.** `signUp` and `signIn` return `SETUP_REQUIRED`, so nobody can register before the owner does.
- **The token is single-use and expires after an hour.** Only its hash is stored, and a new one is printed on the next start if setup still hasn't happened.
- **Logs can be shared**, so production can set the token instead: with `DEF9_SETUP_TOKEN` in the environment, auth uses it and prints the link without the token.

## The auth provider

Auth implements the core's interface:

```ts
resolve(req)              // cookie → sha256 → session row → user + roles
hasRole(user, role)
hasPermission(user, name) // union of the user's roles' grants, cached per call context
```

Every user is checked the same way, `system_admin` included: a permission passes only if one of the user's roles has a grant row for it.

## Later

- **With email (Day 1):** extension points and `bind()` arrive, auth declares `sendEmail`, and the email module fills it. That enables email verification (`requireEmailVerification`, a `verify` token purpose) and self-service password reset (`requestPasswordReset`, which always answers OK so it never reveals whether an account exists). Requiring verification without a bound `sendEmail` stops the app at startup.
- **Agent tokens:** opaque, hashed, scoped tokens for MCP.
- **Strategies:** a generic OIDC strategy (Auth0, Okta, Keycloak, Cognito), a Clerk preset, and Auth.js once a Next.js integration exists.
- **UI:** sign-in, sign-up and reset pages, an account page with sessions, and admin screens for users and roles.
- **More:** magic links and two-factor authentication.
