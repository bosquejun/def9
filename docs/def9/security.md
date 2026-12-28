# Security defaults

The core enforces security by default, so module authors can't forget it.

1. **Every operation requires an authenticated caller unless it opts out.** `auth` is `'public'`, `'authenticated'` or one of the module's permissions, and defaults to `'authenticated'`, so forgetting it protects the operation instead of exposing it. One core auth step runs on every request.
2. **An auth provider must be installed** whenever any operation isn't `'public'`. Otherwise the app refuses to start, and the error names the operation and says to add a provider or set `auth: 'public'`. Removing the auth module never leaves a protected operation open.
3. **`output` schemas are mandatory.** Responses are serialized through them, so fields you didn't declare, such as password hashes, tokens or internal IDs, never leak. This also holds for data read across links.
4. **Input is always validated** against the contract's Zod schema before the handler runs, and after the access checks, so a refused caller learns nothing about it.
5. **In-process calls run the same pipeline.** `ctx.api()` and `app.api()` skip only routing, rate limits and body caps. There's no internal back door.
6. **No bypass, for anyone.** Every call goes through the same auth level, permission and policy checks. `system_admin` is a normal role whose grants are seeded, and the system actor runs with those grants.
7. **No implicit actors.** Outside a request, every call names its actor. `asSystem(reason)` requires a reason, which is recorded in the operation's logs. The user ID `system` is reserved, so no auth provider can resolve a caller to it.
8. **Modules are scoped.** Each module is mounted under its own `/api/v1/<id>` prefix, can't remove the core's middleware, and can't reach another module's tables or services. An [extension](composition.md#extensions) can only refuse another module's operation, as the same caller and after the access and input checks. If it breaks, the operation doesn't run.
9. **Other sites can't use a visitor's session.** Writes from another origin are refused, and a server that only listens locally only answers to local names. Every response carries security headers. See [Browser requests](#browser-requests).
10. **Rate limits are on by default.** Sign-in, sign-up, setup and the password routes ship with limits, and any operation can declare one. See [Rate limits](#rate-limits).
11. **Agents get scoped tokens** and can never act as the system actor. Mutations are exposed to agents only when you opt in, and destructive ones require human confirmation. See [ai-native.md](ai-native.md).

## Browser requests

A browser sends the session cookie with requests that other sites start, so Def9 checks where a request comes from. None of this needs setup when the pages and the API share an origin.

The settings are app-wide, under `security`. The rules live in `@def9/http`: the REST adapter checks the origin of writes, and `createHostProtection()` decides the hostname check, the headers and CORS. A framework adapter only applies its answer to every response, and proves it with the [shared adapter tests](../../packages/http/tests/support/host-protection.ts).

### Origins

Any request other than a `GET` is refused with `403 ORIGIN_NOT_ALLOWED` when a page on another origin sent it. This also holds for public operations, so another site can't sign a visitor in to its own account. People do come back from [Google or GitHub](auth.md#google-and-github) through a link, so there a value in their own cookie proves that this browser started the sign-in. Def9 trusts the browser's `Sec-Fetch-Site` header, and compares `Origin` with the request's host when it is missing. Clients that send neither, such as `curl` and servers, pass. Another subdomain counts as another origin.

Name the other origins that may write, exactly as browsers send them:

```ts
defineConfig({
  security: { allowedOrigins: ["https://admin.example.com"] },
})
```

Origins are matched exactly, so a wildcard is refused at startup. On its own this doesn't turn on CORS, so it covers pages whose requests reach the API without a preflight, such as through a proxy that changes `Host`.

### CORS

`cors: true` lets pages on `allowedOrigins` call the API directly and read its answers, with cookies. It is off by default, and refuses to start without an origin to allow.

- **One list.** An origin that may read may also write, so nobody can allow an origin in one place and forget the other.
- **Preflights** are answered by the host, before routing, for the headers the REST adapter reads. Browsers keep the answer for 10 minutes.
- **Every answer** to an allowed origin carries the headers, errors included, so the client can read why a call failed. Scripts can also read `X-Request-Id`, `Retry-After` and `Idempotent-Replayed`.
- **Other origins** get no CORS headers. Every response has `Vary: Origin`, so a shared cache can't mix them up.
- **Cookies** stay `SameSite=Lax`, so a session works from another subdomain of the same site, but not from an unrelated domain. Those callers need an API key.

### Local servers

Fastify listens on `127.0.0.1` by default. Such a server only answers to `localhost`, names under `.localhost`, and loopback addresses, so a site that points its own domain at `127.0.0.1` gets `403 HOST_NOT_ALLOWED`. The check is off with [`trustProxy`](#behind-a-proxy), where the proxy decides which names work, and when the app listens on another address. A reverse proxy on the same machine that keeps the original `Host` therefore needs `trustProxy: '127.0.0.1'`. Hosts in `allowedOrigins` also pass, for a tunnel to a development server.

### Response headers

Every host sets these on every response, errors included:

| Header                         | Value                                                                                                                                                                                                                                        |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `X-Content-Type-Options`       | `nosniff`                                                                                                                                                                                                                                    |
| `X-Frame-Options`              | `DENY`                                                                                                                                                                                                                                       |
| `Referrer-Policy`              | `no-referrer`                                                                                                                                                                                                                                |
| `Cross-Origin-Resource-Policy` | `same-origin`                                                                                                                                                                                                                                |
| `Content-Security-Policy`      | `default-src 'none'; frame-ancestors 'none'`. The API reference gets only `frame-ancestors 'none'`, because it runs its own scripts. The [admin](admin.md) may load scripts, styles and fonts, and call APIs, from the app's own origin only |
| `Strict-Transport-Security`    | `max-age=31536000`, only when the request arrived over HTTPS. Behind a proxy this needs `trustProxy`                                                                                                                                         |

An app that calls `mountFastify()` on its own Fastify instance gets the origin check. `protectFastify()` adds the rest to one scope, so the server's own pages keep their scripts:

```ts
server.register(async (scope) => {
  protectFastify(scope, { allowedOrigins, cors: true })
  mountFastify(scope, adapter)
})
```

Give `createRestAdapter()` the same `allowedOrigins`, so they may write. Pass `listenHost` for the hostname check, unless a trusted proxy is in front.

## Rate limits

Rate limiting is part of the core and needs no setup. [Auth's sign-in, sign-up, setup and password routes](auth.md#sign-in-limits) ship with limits, and so do operations of the other modules that cost something or could be guessed at, such as a payment page, an invite or [an organization's brand](organizations.md#brand). Other operations have none until you declare one or set an app-wide `default`. Over a limit, a caller gets `429 RATE_LIMITED` with a `Retry-After` header.

### On an operation

See [Contracts](../../apps/docs/content/docs/%28guide%29/contracts.mdx), and [Deploy](../../apps/docs/content/docs/%28guide%29/deploy.mdx) for app-wide limits.

- `window` is a number with `s`, `m`, `h` or `d`.
- `by: 'caller'`, the default, counts per signed-in user, or per IP address for an anonymous caller. `by: 'ip'` always counts per IP address, which suits public operations such as sign-up.
- Every request counts, whether it succeeds or not. Refused ones don't.
- Only requests are limited. Calls through `ctx.api()` and `app.api()` aren't.

A `resource()` takes `rateLimit` too. The limit applies to each generated operation, counted separately, so listing items doesn't use up the limit for creating them.

### In a service

Use `rateLimit.attempt()` to count only failures, or to count by something in the input:

```ts
export const couponsService = defineService(shop, {
  setup: ({ rateLimit, appError }) => ({
    async redeem(userId: string, code: string) {
      const attempt = await rateLimit.attempt([
        { name: "coupon", key: userId, max: 5, window: "1h" },
      ])
      const coupon = await find(code)
      if (!coupon) throw appError("UNKNOWN_COUPON", "No such coupon.")
      await attempt.succeeded()
      return coupon
    },
  }),
})
```

The attempt is counted before the work, so simultaneous guesses can't slip past. `succeeded()` takes it back. Keys are stored only as hashes. Add `'RATE_LIMITED'` to the operation's `errors` so the API reference shows it.

### In the app

```ts
defineConfig({
  security: {
    rateLimit: {
      default: { max: 300, window: "1m" },
      operations: {
        "auth.signUp": { max: 5, window: "1h", by: "ip" },
        "feedback.submitVote": false,
      },
    },
  },
})
```

Operation names come from the modules in the config, so the editor suggests them and a wrong one is a type error. They're checked again when the config loads. An entry replaces the whole limit in the contract, adds one, or removes it with `false`.

The most specific limit wins:

1. `operations` in the app config, for one operation in this app
2. `rateLimit` on the operation in the contract
3. `rateLimit` on its `resource()`
4. `default` in the app config, which is off unless you set it

`default` covers every operation that has no limit of its own, and counts each one separately. An operation or resource can skip it with `rateLimit: false`. The config comes before the contract so an app can change the limits of a module it installs.

`security: { rateLimit: false }` turns every limit off. Sign-in has its own setting, [`auth({ signInLimits })`](auth.md#sign-in-limits).

### Where counts are kept

`memoryRateLimit()` is the default and keeps counts in the process. They start over on a restart, and each instance of an app counts on its own, so three instances allow up to three times the limit. Stores shared between instances, in the database and in Redis, are planned.

A store implements `RateLimitProvider` from `@def9/core/adapters`: one atomic `add`, plus `reset`. Pass it as `security: { rateLimit: { store } }`. An adapter should pass the [shared store tests](../../packages/def9/tests/support/rate-limit-store.ts). If a store fails while the app runs, requests go through unlimited and the error is logged, so an outage there doesn't stop the app. A store that can't open stops startup.

### Behind a proxy

Behind a load balancer or reverse proxy, every request arrives from the proxy's address, so all callers would share one limit. Tell Fastify which addresses are your proxies:

```ts
fastify({ trustProxy: ["10.0.0.0/8"] }) // or DEF9_TRUST_PROXY=10.0.0.0/8
```

Avoid `trustProxy: true` unless only the proxy can reach the app, because callers could then send a made-up address. IPv6 callers are counted by their /64 network.

## Permissions and policies

- **Permissions** answer "may this user do this kind of thing at all?" They're declared in the contract and checked by the core through the auth provider.
- **`can` policies** answer "may this user do this to _this_ record?" They need the row, so they live on the server, next to the handlers.

## Ownership policies

`auth` and permissions decide whether someone may do a kind of thing at all. Ownership decides whether they may do it to a particular record.

### Custom operations

Custom operations (`hideItem`, `submitVote`) have a service, so ownership checks are plain code there:

```ts
if (item.ownerId !== ctx.authUser.id) throw ctx.error("FORBIDDEN")
```

### Resource operations

Resource operations are generated and have no service of their own, so they take a policy from `defineResourcePolicy()`, and the resource names its owner column with `ownedBy`. That column can be an entity field or [private to the model](contract.md#the-owner). See [Permissions](../../apps/docs/content/docs/%28guide%29/permissions.mdx).

`scope` returns `true` for every row, `false` for none, or the values a row must have, by entity field or private owner column. An array allows any of its values, as in `{ teamId: teamIds }`. Rules receive `authUser`, `actor`, `can` and `use`, which resolves the module's services. An empty object or an undefined value fails the operation instead of allowing every row.

### How it runs

12. The `auth` level or permission is checked first.
13. **`scope` filters the query** for `list`, `get`, `getMany`, `update` and `remove`, so rows outside it are never loaded.
14. **A row outside the scope returns `NOT_FOUND`**, never `FORBIDDEN`, so nobody can learn that someone else's record exists.
15. **For a row inside the scope, `can.update` and `can.remove` decide.** False returns `FORBIDDEN`.
16. **`create` sets the owner** from `ctx.authUser.id` through `ownedBy`, so clients can't create rows owned by someone else. The owner column is read-only for clients. Scope does not apply to `create`, so make any other field the scope uses `readOnly`, or callers can set it.

### Safety nets

- **Link reads are scoped.** `getMany` across a link applies the target resource's scope for whoever is calling.
- **The system actor gets no special pass.** A policy sees `actor.kind === 'system'` and must allow it on purpose.
- **`can` in a policy** is the same permission check as an operation's `auth`, and takes the same permission values, resolved through the auth provider.
- **Startup warns** about any resource without a permission or a policy that allows `update` or `remove`: every signed-in user can change every row. `def9 check` will report the same.

## Security tests

`bun run --filter @def9/security-tests test` starts a real app on its own port and database and attacks it over HTTP. The app installs auth with every strategy and a [notes module](../../tests/security/tests/support/notes.ts) with public, signed-in, permission and owned routes. The suites follow the [OWASP API Security Top 10](https://owasp.org/API-Security/editions/2023/en/0x11-t10/):

| Suite                                                                    | Risks      | Checks                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Access](../../tests/security/tests/access.test.ts)                      | API5       | Every route as an anonymous caller, a user, a system admin, an API key, and a user and a key with each single permission                                                                                                        |
| [Ownership](../../tests/security/tests/ownership.test.ts)                | API1, API3 | Other callers' records look like unknown IDs, and callers can't set owners, roles, hashes or read-only fields                                                                                                                   |
| [Credentials](../../tests/security/tests/credentials.test.ts)            | API2       | Cookie attributes, sign-out, removed users, revoked keys, misplaced and malformed credentials, and password guessing                                                                                                            |
| [Google and GitHub](../../tests/security/tests/provider-sign-in.test.ts) | API2       | Finishing a sign-in in another browser or twice, someone else's email address at a provider, other users' connected accounts, an intruder's account after a password reset, what is stored and logged, and pages on other sites |
| [Leaks](../../tests/security/tests/leaks.test.ts)                        | API3, API8 | No secrets or internal errors in responses, logs or the database file, and no injection through IDs or cursors                                                                                                                  |
| [Isolation](../../tests/security/tests/isolation.test.ts)                | API1       | About 10,000 requests with one organization's IDs, from another's owner and key, a former owner, a stranger, nobody, an admin and the app's key. None may show or change its records.                                           |
| [Input](../../tests/security/tests/input.test.ts)                        | API4, API8 | About 1,900 requests with one thing wrong each, to every route: malformed and deeply nested JSON, wrong types, huge values, bad cursors, IDs and content types. None may return a 500                                           |
| [Races](../../tests/security/tests/races.test.ts)                        | API2       | Setup, sign-up and reset tokens used several times at once, and sign-ins during a password change or a removal                                                                                                                  |
| [Failures](../../tests/security/tests/failures.test.ts)                  | API8       | A database that breaks while the app runs: every request fails without details, nobody is signed out, and the app recovers with it                                                                                              |

The access suite reads the routes from the app's own OpenAPI document and compares them with a table written by hand. A new auth route fails it until someone adds the route with who may call it. Every response in every suite is also checked against that document, with a JSON Schema validator Def9 doesn't use, so an undocumented status, field or error code fails.

The other risks are covered elsewhere or still open: [rate limits](#rate-limits) (API4) and [browser requests](#browser-requests) (API8) have their own package tests, and Def9 makes no outgoing requests to an address from user input (API7).

### In CI

The [workflow](../../.github/workflows/ci.yml) runs on every pull request, on `main`, and weekly:

- Lint, type checks and every suite on Node 24 and 26, and every suite on Bun. Run them with `bun run test` and `bun run test:bun`.
- Every suite that touches a database, on Postgres. Run them with `bun run test:postgres`, which needs Docker.
- `bun audit` for known vulnerabilities, [Gitleaks](https://github.com/gitleaks/gitleaks) for secrets anywhere in the Git history (false alarms go in `.gitleaksignore`, one by one), and [Semgrep](https://semgrep.dev) for unsafe code.
- `bun run test:load`, which sends reads and transactional writes to an app and reports requests per second and response times. It never blocks a change, because shared runners vary too much.
