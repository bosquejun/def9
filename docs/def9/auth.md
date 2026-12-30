# Auth module

`@def9/auth` is the first official module and lives in `packages/modules/auth`. Its auth provider implements the core's `AuthProvider` interface. The provider delegates credential resolution to a strategy and permission checks to the app's grant lookup.

This page describes v0.1: password accounts with no email and no UI. The admin's screens and [sign-in with Google and GitHub](#google-and-github) came after it. Sections after [What ships today](#what-ships-today) describe the rest of the v0.1 design. See [Later](#later) for what comes after it.

## What ships today

Install the module with no options and it signs users in with cookie sessions stored in its own tables:

```ts
import auth, { basic, bearer, session } from "@def9/auth"
import { defineConfig } from "@def9/core"
import { sqlite } from "@def9/sqlite"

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

- **Without `session()`**, `signUp` creates the account without signing in, and `signIn` returns `403 SESSIONS_DISABLED`, even for a wrong password. Signing in with Google or GitHub does too.
- **Without `bearer()`**, `createApiKey` returns `403 API_KEYS_DISABLED`, so nobody holds a key the app won't accept. `auth({ provider })` replaces the strategies with any `AuthProvider`.

### Other options

The [Auth page](../../apps/docs/content/docs/%28modules%29/auth/index.mdx) lists them. Each setting except `hasPermission` can also come from an [environment variable](../../apps/docs/content/docs/%28reference%29/environment.mdx). A value in the config wins. `hasPermission` also turns off [first-admin setup](#first-start-system-admin-setup), and `asSystem()` calls pass it the user ID `system`.

### Sign-in limits

Wrong passwords are limited three ways. `signIn` and `basic()` share the counts.

- **Over a limit**, sign-in answers `429 RATE_LIMITED` without checking the password, and the same way for an email nobody has.
- **Right passwords don't count**, and clear the first counter.
- **Existing sessions and API keys keep working** while sign-in is limited.
- **Keep `email` high.** Reaching it refuses the owner too. Someone blocked by the first two limits can't add to it, so it takes several addresses to reach.
- **`basic()` checks the password on every request**, so more than 10 simultaneous requests for one email can be refused. Use API keys for scripts.

`signUp` allows 20 requests an hour from one IP address. `completeSetup` and `resetPassword` allow 10 in 15 minutes. Change these with [`security.rateLimit.operations`](security.md#in-the-app). `changePassword` allows 10 wrong passwords in 15 minutes for each user, `setPassword` 10 requests an hour, and `finishProviderSignIn` 50 failed tries in 15 minutes from one IP address.

Limits by IP address need the real address, so set [`trustProxy`](security.md#behind-a-proxy) behind a proxy.

### Operations

The [Auth page](../../apps/docs/content/docs/%28modules%29/auth/index.mdx) lists every operation, permission and error, from the contract.

Emails are compared in lowercase. `roles` holds the names of the user's roles. A user without a name has `name: null`. Until the first system admin exists, `signUp` and `signIn` return `403 SETUP_REQUIRED`. `getSignUp` says whether `signUp` accepts people now, so a sign-in page knows whether to offer it.

### Roles and permissions

A user holds roles, and a role grants permissions. A permission check passes only if one of the user's roles grants it, counting the [two that everyone has](#the-public-and-authenticated-roles). Role operations need `auth:roles.manage`, except `listRoleChoices`, which any signed-in caller may use. The `users` operations need the matching `auth:users.*` permission, except `getMe` and `updateMe`, which only reach the caller's own account. Users have their own REST base, `/api/v1/users`. Roles are under `/api/v1/auth/roles`.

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
- **It belongs to one place.** Created inside a tenant, such as an organization, it works only there, and `auth__api_keys.tenantId` says where. That's empty for the app's own keys, which work only outside tenants. See [who runs the app](organizations.md#who-runs-the-app).
- **Nobody can create a key with more access than they have.** The creator needs every permission the roles grant, or `auth:roles.manage` for one of the app's own keys. Inside an organization, only the creator's role there counts. With your own `hasPermission`, Def9 can't compare permissions and skips this check, and your function receives the key's ID.
- **Handlers see a service.** `actor` is `{ kind: 'service', id }`, and `authUser` is `{ id, principal: 'service', name, roles }` with a `key_` ID. Records a key creates through `ownedBy` belong to the key, so don't point an owner column at `auth__users` with a foreign key if keys may write to it.
- **It can't act on accounts or keys.** `getSession`, `signOut`, the session operations, `changePassword`, `setPassword`, the operations for connected accounts, `createResetToken` and the key operations answer `SIGN_IN_REQUIRED`, whatever the key's roles. A stolen key therefore can't replace itself, and revoking it ends the access. The exception is a key with `auth:roles.manage`, which can make any account an admin, so avoid giving it to one.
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
- **A reset disconnects Google and GitHub too.** Whoever got into the account may have connected one of their own, which would still open it after the new password. The reset signs its owner in, so they can connect theirs again at once. Changing a password keeps them, because the admin lists them on the same page.
- **API keys aren't affected.** If an account that could manage keys may be compromised, check `listApiKeys` for keys it created and revoke them.
- **If the only system admin forgets their password**, server code can issue the token: `app.api(auth).asSystem("recover admin").createResetToken({ userId })`.

See the [password reset tests](../../packages/modules/auth/tests/password-resets.test.ts).

### Google and GitHub

`auth({ signInWith: [google(), github()] })` lets people sign in with an account they have there. The [docs page](../../apps/docs/content/docs/%28modules%29/auth/google-and-github.mdx) shows how to set it up. A provider without its client ID and secret is hidden, and the module warns about it on startup. With only one of the two, the app doesn't start.

1. `startProviderSignIn` takes a provider and `returnTo`, a page of the app, and answers with the provider's address for the browser to open.
2. The person agrees there, and the provider sends them to `returnTo` with a `state` and a `code`.
3. That page passes both to `finishProviderSignIn`. The server exchanges the code for who they are, finds or creates the user, and starts a normal session.

`connectIdentity` starts the same trip for someone who is signed in, and adds the account to theirs.

**The app's own page finishes the sign-in**, because the core has no raw routes, so no operation can answer with a redirect. With raw routes, the provider could return to the API, which would send people on to the app. That would save each frontend its return page, and only one address would have to be registered.

**Nothing is stored for a visitor.** `state` holds the provider, `returnTo` and an end time 10 minutes away, signed with the random token in the browser's session cookie. A visitor's browser gets a token of its own for this, which opens nothing. The PKCE verifier and Google's nonce come from the same token, so a code that leaks is worth nothing elsewhere. Another browser can't finish the sign-in, which also keeps an attacker from signing someone in to the attacker's account.

**An email address never decides whose account it is.** Def9 doesn't check the addresses people sign up with. If a matching address were enough, someone could sign up with a victim's address and a password, wait until the victim continues with Google, and share the account from then on. So the first sign-in with a taken address answers `EMAIL_TAKEN`, and the owner connects the two after signing in. From then on, only the provider's own user ID counts, so a changed address changes nothing.

- **Creating an account** needs an address the provider has checked. `signUp: false` refuses new people without an [invite](#invites-while-sign-up-is-off), and still lets everyone in who is connected.
- **Connecting an account and setting a first password** need a sign-in from the last 15 minutes, because both leave a lasting way in for whoever finds a browser open. Removing one doesn't. While someone is at the provider they get 10 minutes more. Their session is checked again once the provider has answered, because a password reset may have ended it by then.
- **The last way to sign in can't be removed.** Accounts at a provider the app no longer has don't count as one.
- **Def9 keeps the provider's user ID and the address last seen there**, and no tokens, so there's nothing to steal that opens the account at Google or GitHub.
- **Requests to a provider** go only to its own addresses, never follow a redirect and stop after 10 seconds. The log gets the status and the short error code of a refusal, never the rest of the answer.

A code can be all digits, and a router that reads it as a number shortens it. The admin's router keeps such text whole, and all of the stand-in's GitHub codes are digits, so the checks would notice.

Setting `url` on a provider points it at a stand-in on the same machine. `node scripts/try-sign-in.mjs` runs the sample with one, and `bun run check:sign-in` uses it to click through the admin. The definition of a provider isn't exported yet. It should first prove itself with a third one, such as generic OIDC.

See the tests for [the rules](../../packages/modules/auth/tests/identities.test.ts), [the return](../../packages/modules/auth/tests/provider-return.test.ts), [providers that fail](../../packages/modules/auth/tests/provider-faults.test.ts) and [attacks over HTTP](../../tests/security/tests/provider-sign-in.test.ts).

### Clerk and other services

`auth({ signInWith: [clerk()] })` lets people sign in with Clerk, and `jwt()` accepts those of any service that issues JWTs. The docs pages for [Clerk](../../apps/docs/content/docs/%28modules%29/auth/clerk.mdx) and [others](../../apps/docs/content/docs/%28modules%29/auth/other-services.mdx) show how to use them.

[A provider](../../packages/modules/auth/src/sign-in-providers/provider.ts) has up to two ways in, and both find the same person by the provider's ID for them:

| Way      | What happens                                                                  | Who has it                        |
| -------- | ----------------------------------------------------------------------------- | --------------------------------- |
| `page`   | A button sends people to the provider and starts a session when they are back | `google()`, `github()`, `clerk()` |
| `tokens` | A frontend sends the provider's own token with each request, and none starts  | `clerk()`, `jwt()`                |

**They aren't strategies**, because a strategy only checks a credential, and the admin needs a button. Clerk's button uses its OpenID Connect endpoints, as Google's does, and needs an OAuth application there. Without one, only the button is missing. Tokens are tried after the strategies, so a session here wins.

**The service signs people in, and Def9 keeps the rest.** Each person gets a normal user, found by the service's ID for them in `auth__identities`, so roles, organizations and billing need nothing new.

- **A first request creates the account**, so a frontend has no extra step. Requests at the same moment share one try, and a refusal is remembered for a minute, so someone who can't have an account doesn't make the app ask the service each time.
- **A refusal is a `401`, not an error.** `resolve()` runs for public operations too, which have to keep working. The log and `openTokenAccount` say why.
- **An outage is an error.** Without the service's keys, `null` would tell people who are signed in that they aren't, and clients would drop their data.
- **`signUp` is separate.** The service decides who may sign up, and an app that uses one wants password sign-up closed. It covers the button too, since both ways open the same account.
- **[An email address never decides whose account it is](#google-and-github)** here either. `connectTokenAccount` needs a recent cookie session, and a password reset disconnects the service.
- **Clerk signs other tokens with the same key.** Only session tokens have a `sid`, so tokens from its JWT templates don't count, nor do OAuth access tokens, whose type is `at+jwt`. `jwt()` requires an audience for the same reason.
- **Clerk's cookie needs `authorizedParties`.** Clerk warns that a cookie without that check invites requests from other sites.
- **[`jose`](https://github.com/panva/jose) checks signatures.** It has no dependencies of its own, and loads with the first token.

Left out: Clerk's organizations and roles, webhooks for people who change or leave at Clerk, and more than one service with tokens in an app. All of this was tested against a stand-in, never a real Clerk app.

### Users, profiles and identities

- **`User`** is the stored sign-in record: an email, a name and a password hash, with roles linked to it. Someone who only signs in with Google or GitHub has no hash.
- **`authUser`** is the caller making the current request, in handlers and policies: a signed-in user, or a service with `principal: 'service'`, such as an [API key](#api-keys). A custom lookup can return any caller.
- **A profile** (avatar, bio, preferences) belongs in its own module, with its own table linked by user ID. Give it a base path other than `/users`, which the auth module serves.
- **Identities** link a user to the accounts they sign in with elsewhere, at [Google or GitHub](#google-and-github).

### Storage

```
auth__users     id (usr_), email (unique), name?, passwordHash?, createdAt, updatedAt
auth__sessions  id (ses_), tokenHash = sha256(token) (unique), userId → users (cascade), ip?, userAgent?, lastSeenAt, expiresAt, createdAt
auth__identities  id (idn_), userId → users (cascade), provider, providerUserId (unique with provider), email?, createdAt
auth__api_keys  id (key_), name, tenantId (empty for the app's own), createdBy, keyHash (unique), expiresAt, createdAt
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
- **Not yet built:** sliding session expiry.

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

You can [list your own sessions and end them](#sessions). The sections below describe the v0.1 design.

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
password_resets  id = userId → users (cascade), tokenHash, issuedBy, expiresAt
roles            id, name (unique)                                           'system_admin' is built in, with a fixed ID
permissions      name (unique), firstSeenAt                                  registry of every permission ever seen
role_permissions roleId → roles (cascade), permission                        unique (roleId, permission)
user_roles       userId → users (cascade), roleId → roles (cascade)          unique (userId, roleId)
```

- `passwordHash` is added with `.extend()` in the model, so it never exists in the contract and can't reach an output schema.
- `password_resets` holds at most one pending reset per user. Email verification gets its own storage once email exists.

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

## Invites while sign-up is off

`signUp: false` keeps strangers out, not the people someone invited. `signUp` and `finishProviderSignIn` take an `invite`, and auth asks the tenant provider's `isInviteOpen` whether it would still work. Auth never learns what it's for, and without a tenant provider no invite does.

- **One invite, one account.** It stays open until it's accepted, so auth stores its hash in `auth__invited_accounts` in the transaction that creates the account. A leaked link can't make more. A failed attempt, such as a weak password, doesn't count. Removing the account doesn't free the invite.
- **It isn't used up.** The new person still accepts it to join.
- **A provider never sees it.** It waits in the browser and goes only to `finishProviderSignIn`, not into the state that Google gets.
- **While sign-up is on**, `invite` is ignored.

## First start: system admin setup

### The `system_admin` role

- **Built in**, created by auth's first migration.
- **A normal role with seeded grants.** It goes through the same checks as every other role: there is no bypass anywhere. Its power comes only from the grant rows auth seeds for it.
- **Seeded once per permission.** Auth keeps a `permissions` registry (`name, firstSeenAt`). On startup, any permission it has never seen before is recorded and granted to `system_admin` once. A grant a system admin later removes on purpose stays removed.
- **Can't be deleted or renamed**, always keeps `auth:roles.manage`, and `admin:access` when the admin is installed, and the last user holding it can't lose it. Apps create their own editable roles (an "editor", say) next to it.

### The `public` and `authenticated` roles

- **Built in, added at startup, and empty.** New permissions are never added to them. If the app has a role of that name, the built-in one is called "Public (built in)" or "Authenticated (built in)".
- **Held by everyone, and never stored on an account.** `authenticated` counts for every signed-in person, but for no API key or service. `public` counts for everybody. Neither can be assigned, given to a key, or taken away.
- **Neither can manage access.** They refuse every `auth:*` and `admin:*` permission, and `public` refuses any that its module didn't mark with `visitors: true`.
- **Neither counts inside an organization.**
- **With your own `hasPermission` or `provider`**, neither does anything.

[The spec](../specs/default-roles.md) has the reasons.

### The `Owner` role

- **Built in, only in apps with tenants**, such as those with organizations. Auth adds it at startup with what `system_admin` grants then, minus permissions with `scope: "app"`. If the app has a role of that name, it's called "Organization owner".
- **Seeded like `system_admin`** from then on, with each new permission whose scope is `"tenant"`, the default.
- **Never held app-wide.** `assignRole` and the app's own API keys refuse it, and it can't be given a permission with `scope: "app"`.
- **Can't be deleted, or changed from inside an organization.** Whoever runs the app can rename it, because everything finds it by its ID, and its permissions can be changed without touching `system_admin`.

### Roles of an organization

`auth__roles.tenantId` says who a role belongs to: an organization, or the app when it's empty. Names are unique within each.

- **The same operations serve both.** `resource(Role, { tenant: "optional" })` and its siblings work on the open organization's roles, or on the app's own outside any. A role that belongs elsewhere answers `404 ROLE_NOT_FOUND`, so its ID tells nobody anything. Assigning roles to accounts and listing who holds them stay app-wide.
- **A role is held only where it belongs.** `canGrantRoles` refuses any other. The exceptions are `Owner` and what the tenant provider lists in `sharedRoles`, such as an app's own `ownerRole`.
- **Managing roles raises nobody's access there.** An editor can only add permissions they have in that organization, and can't change or remove a role that grants more. Permissions with `scope: "app"` aren't offered. Outside organizations, `auth:roles.manage` still amounts to full access.
- **Migration `0011_role_tenant`** makes the tables again, because SQLite can't drop the old rule on names. Members of organizations held the app's roles before, so each organization gets a copy of those it uses, and its members and unused invites move to the copy. The app's own role and who holds it stay as they were. A migration can't read the `ownerRole` option. If some organization has nobody holding a built-in role, the roles that every organization has in use stay shared.
- **Removing an organization leaves its roles behind** as rows nothing can reach.

### The setup flow

1. **On each start without a system admin**, auth stores the digest of a setup token and logs how to use it. A generated token lasts an hour.
   - With the admin installed, the log has a link, `/admin/auth/setup#token=…`. It starts with the app's `url` from the config or `DEF9_APP_URL`. Without either, it's only a path. Def9 never guesses the address from a request, because the sender chooses that header.
   - Without the admin, the log has the token itself.
   - Under `def9 develop` the link leads to the admin with hot reload, and the CLI opens it once per run. The token stays the same for the run, so a restart doesn't break an open page.
2. **`POST /api/v1/auth/setup`** takes the token with an email, a password and an optional name. It creates the user, grants `system_admin` and signs them in through the session effect:
   ```sh
   curl http://127.0.0.1:39490/api/v1/auth/setup -H 'content-type: application/json' \
     -d '{"token":"…","email":"you@example.com","password":"…"}'
   ```
3. **After that, the operation answers `SETUP_DONE` (404).**

An app that already had users before roles existed goes through setup too. Sending an existing account's email and password promotes that account.

`GET /api/v1/auth/setup` says whether setup is still needed. The admin's sign-in screen asks it and goes to the setup page. That page takes the token from the link, or asks for it.

### Safety

- **Nobody can register before the owner does.** `signUp` and `signIn` return `SETUP_REQUIRED` until setup is done. Existing sessions and API keys keep working.
- **The token is single-use.** Only its hash is stored, and every start without a system admin replaces it. If several instances share a database, the last one to start holds the valid token.
- **Logs can be shared**, so production can set the token instead. With `DEF9_AUTH_SETUP_TOKEN` in the environment, auth uses it without logging it, and it stays valid until setup is done.
- **The token comes after the `#`**, which browsers never send. It stays out of access logs, and the page removes it from the address once it has read it.
- **`/admin` never hands out the token.** It leads any visitor to the setup page, which then asks for it.
- **A wrong token reveals nothing else.** The token is checked before the email and password.

## The auth provider

The provider exposes the core's five hooks. The local strategy implements credential resolution.

```ts
resolve(credentials) // delegates to the strategy
hasPermission(user, name) // checks grants by user ID
visitorsMay(name) // whether the public role grants it, for a permission marked for visitors
canGrantRoles(user, roles, scope) // whether the user may give these roles to someone
accountExists(userId) // whether the account, or a working API key, is still there
```

Def9 asks `accountExists` before something a person left behind acts for them, such as an invite. An ID in another form than auth's own counts as existing, since an app may keep its users elsewhere.

A permission passes only if one of the user's roles has a grant row for it. This also applies to `system_admin`.

## Later

- **With email, once a provider is chosen:** auth declares a `sendEmail` [gap](composition.md#gaps-and-bindings), and the app fills it with the email module. That enables email verification (`requireEmailVerification`, a `verify` token purpose) and self-service password reset (`requestPasswordReset`, which always answers OK so it never reveals whether an account exists). Requiring verification without a bound `sendEmail` stops the app at startup.
- **Agent tokens:** opaque, hashed, scoped tokens for MCP.
- **More providers:** generic OIDC (Auth0, Okta, Keycloak, Cognito) as another entry in `signInWith`.
- **Token services:** presets for Better Auth and Auth.js, next to [`clerk()` and `jwt()`](#clerk-and-other-services).
- **UI:** a page to reset a password. The admin already has sign-in, sign-up for apps with [organizations](organizations.md#in-the-admin), pages for sign-in methods and sessions, and [screens for users and roles](admin.md#settings-pages).
- **More:** passkeys, two-factor authentication and, with email, magic links.
