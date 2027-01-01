# @def9/fastify

## 0.11.0

### Minor Changes

- e1fae3b: Use `upload()` and `download()` from `@def9/http/routes` to stream files through Fastify or Next.js with the same access checks and rate limits as other operations. Set `maxBytes` per upload and `requestTimeoutSeconds` on Fastify for slow connections. Call these routes with Fetch. The JSON client omits them.

### Patch Changes

- Updated dependencies [e1fae3b]
  - @def9/http@0.11.0
  - @def9/core@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [8ea7900]
  - @def9/core@0.10.0
  - @def9/http@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [7953f46]
  - @def9/core@0.9.0
  - @def9/http@0.9.0

## 0.8.0

### Minor Changes

- 0cbbdf7: A module can bring its own frontend. Point its new `site` loader at a file that exports `viteSite()` from the new `@def9/vite` package, and the app serves that Vite app at `/` or any other path, next to the API and the admin. `def9 build` bundles it, and `def9 develop` serves it with hot reload.

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0
  - @def9/http@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [341f2bf]
  - @def9/core@0.7.0
  - @def9/http@0.7.0

## 0.6.0

### Minor Changes

- 8416f4e: Fastify serves module-provided public files. Billing ships customer return pages at `/billing/return` and related result paths. When appUrl points to the site root, hosted flows now default to the built-in return page. Explicit returnTo values still take precedence. Set returnPages to false to keep your previous root redirect and reserve the routes for your app.

  The pages inherit app branding from admin and verify Stripe checkout outcomes for the signed-in payer. Configure the Continue button with returnPages.continueTo (default /).

  Organization checkouts carry the tenant across tabs. Verified organization checkouts can continue to an app-provided local route with returnPages.organizationContinueTo and an :organizationId segment.

### Patch Changes

- Updated dependencies [8416f4e]
- Updated dependencies [2040664]
- Updated dependencies [d017441]
- Updated dependencies [9f444e2]
  - @def9/core@0.6.0
  - @def9/http@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [34b7769]
  - @def9/core@0.5.0
  - @def9/http@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [9a068a6]
  - @def9/core@0.4.0
  - @def9/http@0.4.0

## 0.3.0

### Patch Changes

- ffbc796: Every Def9 adapter has the npm keyword `def9-adapter`, and says what it connects an app to in its `package.json`, such as `"def9": { "category": "cache" }`.
- ffbc796: Call your API from a frontend on another address. Name it in `security.allowedOrigins` and set `security: { cors: true }`, and browsers may call the app from it, with cookies. CORS stays off by default. An origin with a wildcard, which never matched anything, now stops the app at startup.

  If you mount Def9 on your own Fastify server, `protectFastify()` adds the security headers, the hostname check and CORS. Framework adapters get the same rules from `createHostProtection()` in `@def9/http`.

- ffbc796: Every Def9 module and adapter now has the npm keyword `def9`, so one search finds them all, and its `package.json` says which of the two it is, its ID and what it extends.
- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/core@0.3.0
  - @def9/http@0.3.0

## 0.2.2

### Patch Changes

- @def9/core@0.2.2
  - @def9/http@0.2.2

## 0.2.1

### Patch Changes

- 2321cfb: The Def9 logo, wordmark and loader are now blue in light mode, where they were black, and stay white in dark mode. Favicons are blue.
- @def9/core@0.2.1
  - @def9/http@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies [71d79b2]
- Updated dependencies [78c9bd7]
- Updated dependencies [41936c4]
- Updated dependencies [1821b6d]
  - @def9/core@0.2.0
  - @def9/http@0.2.0

## 0.1.7

### Patch Changes

- @def9/core@0.1.7
  - @def9/http@0.1.7

## 0.1.6

### Patch Changes

- f76f91d: Let people safely send a request again after a lost connection. Declare a mutation with `idempotent: true`, and Def9 runs it once for each `Idempotency-Key` and gives repeats the first answer. `@def9/client` adds a key and retries on its own, and takes your own `idempotencyKey` for a "Try again" button. Def9 keeps the answers in the app's database for a day, which `idempotency: { keepFor }` in the config changes.

  An app with such an operation gets one more migration, for the table that holds the answers. Leave the option off for operations that return a secret, because the answer is stored.

- 69c2488: Receive requests from another service, such as a payment provider, with `webhook()` in a contract. The handler gets the exact text of the body and the headers you name, so it can check the sender's signature. The typed client leaves webhooks out.
- Updated dependencies [f76f91d]
- Updated dependencies [ee6c5ca]
- Updated dependencies [bd20c85]
- Updated dependencies [2df0bf7]
- Updated dependencies [69c2488]
  - @def9/core@0.1.6
  - @def9/http@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [893c8da]
- Updated dependencies [44ef482]
- Updated dependencies [6c4b150]
- Updated dependencies [fe93558]
- Updated dependencies [834bf5e]
  - @def9/core@0.1.5
  - @def9/http@0.1.5

## 0.1.4

### Patch Changes

- 22bbb46: `http://localhost:39490/admin` opens the admin while `npm run dev` runs. It ended on a 404 unless you typed a slash at the end, and so did `http://localhost:39491/admin`. Both now work at any `path` you give the admin, and keep the query string. An admin you built with `npm run build` was not affected.
- Updated dependencies [3883bb3]
- Updated dependencies [afe4a83]
  - @def9/core@0.1.4
  - @def9/http@0.1.4

## 0.1.3

### Patch Changes

- bcabcc1: Your app no longer prints a Fastify deprecation warning (`FSTDEP023`) each time it starts.
- @def9/core@0.1.3
  - @def9/http@0.1.3

## 0.1.2

### Patch Changes

- 2d8b946: The API reference at `/api/docs` now looks like the rest of Def9: its colors, type and rounded workspace, in dark and light, starting dark. Request samples use JavaScript `fetch` by default. The fonts and icon come with the package, so the page asks no other server for them, and the links to Scalar's own apps and its telemetry are off.
- Updated dependencies [53337f5]
- Updated dependencies [0e1209b]
- Updated dependencies [1f1e72b]
  - @def9/core@0.1.2
  - @def9/http@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [d7486e9]
  - @def9/core@0.1.1
  - @def9/http@0.1.1

## 0.1.0

### Patch Changes

- Updated dependencies [4407c34]
  - def9@0.1.0
  - @def9/http@0.1.0
