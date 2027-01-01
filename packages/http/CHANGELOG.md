# @def9/http

## 0.11.0

### Minor Changes

- e1fae3b: Use `upload()` and `download()` from `@def9/http/routes` to stream files through Fastify or Next.js with the same access checks and rate limits as other operations. Set `maxBytes` per upload and `requestTimeoutSeconds` on Fastify for slow connections. Call these routes with Fetch. The JSON client omits them.

### Patch Changes

- @def9/core@0.11.0

## 0.10.0

### Minor Changes

- 8ea7900: For framework adapters that serve the admin themselves:

  - `buildAdmin()` can write the admin to a folder you choose, with `outDir` and `workDir`.
  - `developAdmin()` works without a port or an API address, for a framework that passes requests on to it. Hot reload then works through that framework too.
  - `findAdminPath()` returns where the app serves the admin, or `undefined` when it has none or turned it off.
  - `pageHeaders` in `@def9/http` has the admin's security headers.

### Patch Changes

- Updated dependencies [8ea7900]
  - @def9/core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [7953f46]
  - @def9/core@0.9.0

## 0.8.0

### Minor Changes

- 0cbbdf7: A module can bring its own frontend. Point its new `site` loader at a file that exports `viteSite()` from the new `@def9/vite` package, and the app serves that Vite app at `/` or any other path, next to the API and the admin. `def9 build` bundles it, and `def9 develop` serves it with hot reload.

### Patch Changes

- Updated dependencies [0cbbdf7]
- Updated dependencies [0cbbdf7]
  - @def9/core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [341f2bf]
  - @def9/core@0.7.0

## 0.6.0

### Minor Changes

- 2040664: `app.api(module).asPublic()` calls operations as nobody and offers only the ones with `auth: "public"`, so the result is safe to share or cache for everyone.

  `app.api()` and `ctx.api()` now find a module by its ID. Code that a bundler gave its own copy of a module reaches the installed one. Before, that failed with "The app has two copies of module". A config with two copies of a module is still refused.

  For framework adapters, `createFetchHost()` in `@def9/http` serves an app from web requests, with the same protections as the Fastify adapter. An adapter that restarts the app during development can set `developToken`, which keeps the first admin's setup token the same.

- d017441: Decide what everyone may do from the admin, with two new built-in roles. `authenticated` belongs to every signed-in person from the moment they sign up, and `public` to everyone, visitors included. Both start empty, so nothing opens until you add a permission to them.

  - A module opens a permission to visitors with `visitors: true` in `definePermissions()`. The `public` role accepts only those, and `authUser` can then be `null` in the handler.
  - `GET` and `PATCH /api/v1/users/me` let people read their own account and change their name, without a permission.
  - `authenticated` now appears in the `roles` of the session, `authUser.roles` and a user's roles. Check any code that expects an account without roles to have an empty list.
  - If your app has a role called `public` or `authenticated`, it keeps its name and what it grants, and the built-in one gets "(built in)" after its name.
  - API keys don't get `authenticated`. An app with its own `hasPermission` or auth provider isn't affected by either role.
  - The API reference marks operations that can be open to visitors.

### Patch Changes

- Updated dependencies [8416f4e]
- Updated dependencies [2040664]
- Updated dependencies [d017441]
- Updated dependencies [9f444e2]
  - @def9/core@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [34b7769]
  - @def9/core@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [9a068a6]
  - @def9/core@0.4.0

## 0.3.0

### Patch Changes

- ffbc796: Call your API from a frontend on another address. Name it in `security.allowedOrigins` and set `security: { cors: true }`, and browsers may call the app from it, with cookies. CORS stays off by default. An origin with a wildcard, which never matched anything, now stops the app at startup.

  If you mount Def9 on your own Fastify server, `protectFastify()` adds the security headers, the hostname check and CORS. Framework adapters get the same rules from `createHostProtection()` in `@def9/http`.

- Updated dependencies [ffbc796]
- Updated dependencies [9ffcce4]
- Updated dependencies [ffbc796]
- Updated dependencies [ffbc796]
- Updated dependencies [ce604ff]
  - @def9/core@0.3.0

## 0.2.2

### Patch Changes

- @def9/core@0.2.2

## 0.2.1

### Patch Changes

- @def9/core@0.2.1

## 0.2.0

### Minor Changes

- 78c9bd7: What you fill with `bind()` is now called a **gap**: something a module asks your app for, such as the name billing puts on an organization's invoices. It used to be called an extension point, but [an extension](https://def9.dev/docs/extensions) is now a module that adds to others. The old names are gone, so your app may need changes.

  **If you use `bind()` with billing**, pass it `billing.contract.gaps.resolveCustomer` instead of `billing.contract.extensionPoints.resolveCustomer`. `bind()` and `bindings` stay the same.

  **If a module of your own uses `extension()`**, rename these:

  | Before                                                    | Now                                     |
  | --------------------------------------------------------- | --------------------------------------- |
  | `extension()`                                             | `gap()`                                 |
  | `extensionPoints` in `defineContract()`                   | `gaps`                                  |
  | `extensions` in `defineHandlers()`                        | `gaps`                                  |
  | `ExtensionFailedError`, which has the name in `extension` | `GapFailedError`, which has it in `gap` |
  | `ExtensionPoint`                                          | `Gap`                                   |
  | `ExtensionContext`                                        | `GapContext`                            |
  | `ExtensionImplementation`                                 | `GapImplementation`                     |
  | `ExtensionDefaults`                                       | `GapDefaults`                           |
  | `CallExtension`                                           | `CallGap`                               |

  **If you check for the error `EXTENSION_FAILED`**, check for `GAP_FAILED` instead. An operation fails with it when the function you bound, or the module's default, throws or returns the wrong shape. `details.gap` names it, such as `billing.resolveCustomer`. `EXTENSION_FAILED` now only means that an extension broke.

  **If you wrote your own transport**, handle the new `gap_failed` result of `invoke()`. A module's runner has `hasGaps` instead of `hasExtensionPoints`.

### Patch Changes

- 71d79b2: Write extensions: modules that add to other modules. An extension can run your code before another module's operation and refuse it, such as to hold the member limit of a plan:

  ```ts
  const planLimits = defineModule({
    id: "plan-limits",
    contract: defineContract({ operations: {} }),
    adds: { memberLimit: before(organizations, "createInvite") },
    needs: [billing],
    server: () => import("./server/handlers.ts"),
  })
  ```

  The caller of a refused operation gets `403 EXTENSION_REFUSED` with your reason. An app installs an extension like any module, and turns one addition off with `{ ...planLimits(), adds: { memberLimit: false } }`. See [Extensions](https://def9.dev/docs/extensions).

  Any module can now list the modules it calls in `needs`, and the app doesn't start without them. `def9 describe` shows `needs` and `adds` for each module, and `def9 check` names additions without code. When code calls another copy of an installed module, the error says so instead of calling the module missing.

  **If you wrote your own transport**, handle the new `extension_refused` result of `invoke()`.

- Updated dependencies [71d79b2]
- Updated dependencies [78c9bd7]
- Updated dependencies [41936c4]
- Updated dependencies [1821b6d]
  - @def9/core@0.2.0

## 0.1.7

### Patch Changes

- @def9/core@0.1.7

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

## 0.1.5

### Patch Changes

- Updated dependencies [893c8da]
- Updated dependencies [44ef482]
- Updated dependencies [6c4b150]
- Updated dependencies [fe93558]
- Updated dependencies [834bf5e]
  - @def9/core@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [3883bb3]
- Updated dependencies [afe4a83]
  - @def9/core@0.1.4

## 0.1.3

### Patch Changes

- @def9/core@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies [53337f5]
- Updated dependencies [0e1209b]
- Updated dependencies [1f1e72b]
  - @def9/core@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [d7486e9]
  - @def9/core@0.1.1

## 0.1.0

### Patch Changes

- Updated dependencies [4407c34]
  - def9@0.1.0
