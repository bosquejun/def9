# Client

Every module gets a typed client from its contract, for any UI framework or none.

`@def9/client` has two entries, and neither uses a UI framework:

- **`@def9/client`** makes typed calls with `fetch`. A Vue app, a mobile app, a script or another server can use it.
- **`@def9/client/query`** turns that client into [TanStack Query](https://tanstack.com/query) options, which its React, Vue, Svelte, Solid and Angular packages all accept.

## Calling an app

```ts
import { contract as auth } from "@def9/auth/contract"
import { createClient } from "@def9/client"

import { contract as feedback } from "./modules/feedback/contract.ts"

export const api = createClient({ modules: { auth, feedback } })

const { data, meta } = await api.feedback.listTopFeedbacks({ limit: 20 })
```

Key each contract by the ID its module is installed with, because the default URL comes from that ID. Import the contract, never the module's root, which leads to server code.

| Option | Use |
| --- | --- |
| `modules` | The contracts to call, by module ID |
| `baseUrl` | Where the app is served, before `/api`. Defaults to the page's origin. Required outside a browser. |
| `headers` | Headers for every call, or a function that returns them, such as `authorization` with an [API key](auth.md#api-keys) |
| `tenant` | The tenant every call acts in, such as an organization ID, or a function that returns the current one. Sent as the `Def9-Tenant` header. See [Organizations and tenants](organizations.md). |
| `fetch` | Replaces the global `fetch` |

- **Results** are `{ data, meta }`, as for the in-process [`ctx.api()`](composition.md#app-level-calls). `meta.pagination` is present for paginated queries, and `meta` is `null` otherwise.
- **Dates** arrive as ISO strings, and the types say so: an output field declared as `z.date()` is a `string` here.
- **Input** is checked by the server, not before sending. `api.feedback.createFeedback.definition.input` is the Zod schema, for a form that checks earlier.
- **The second argument** takes `{ signal, headers }` for one call. A cancelled call rejects with the signal's reason.
- **Sessions:** a browser keeps the session cookie itself. Node's `fetch` doesn't, so scripts send an API key.
- **Origins:** the pages and the API need to share an origin, directly or through a proxy such as Vite's `server.proxy`. Def9 doesn't send CORS headers. See [Browser requests](security.md#browser-requests).

## Failures

Every failure is a `Def9Error` with `code`, `kind`, `message`, `details` and `operation`, plus `status`, `requestId` and `retryAfterSeconds` when the server sent them. `isError()` narrows one to a code and types its details:

```ts
import { isError } from "@def9/client"

try {
  await api.feedback.submitVote({ itemId })
} catch (error) {
  if (isError(error, api.feedback.submitVote, "ALREADY_VOTED")) {
    error.details.itemId // typed from the contract
  }
}
```

It takes the operation because only the operation knows which codes it declares. A misspelled code is a type error. Two codes come from the client itself:

| Code | When |
| --- | --- |
| `NETWORK_ERROR` | No answer arrived. `cause` has the original error. |
| `INVALID_RESPONSE` | The answer wasn't Def9's, such as a proxy's HTML error page |

### In a form

`formErrors()` sorts a failure into messages: `fields` for bad input, and `form` for everything else. TanStack Form takes that from a submit validator, and the contract's input schema checks the form before it is sent:

```tsx
const create = useMutation(q.feedback.createFeedback.mutationOptions())
const form = useForm({
  defaultValues: { title: "" },
  validators: {
    onSubmit: api.feedback.createFeedback.definition.input,
    onSubmitAsync: async ({ value }) => {
      try {
        await create.mutateAsync(value)
      } catch (error) {
        return formErrors(error)
      }
    },
  },
})
```

- **Write messages for people in the contract**, such as `z.string().min(1, "Enter a title")`. Every client then shows them.
- **Leave out `field.handleBlur`** unless the form validates on blur. TanStack Form clears the last submit's messages on blur, which moves a button just as someone presses it, so the click misses.

## TanStack Query

```ts
import { createQueryOptions } from "@def9/client/query"

export const q = createQueryOptions(api)
```

```tsx
// React
const { data } = useQuery(q.feedback.getFeedback.queryOptions({ id }))
const list = useInfiniteQuery(q.feedback.listTopFeedbacks.infiniteQueryOptions())
const create = useMutation(q.feedback.createFeedback.mutationOptions())
```

```ts
// Vue: the same options, in computed() when the input is reactive
const { data } = useQuery(computed(() => q.feedback.getFeedback.queryOptions({ id: id.value })))
```

The same options work in `useSuspenseQuery`, `prefetchQuery` and a TanStack Router loader's `ensureQueryData`. Def9 doesn't wrap the hooks, so TanStack's own documentation applies as written.

- **What a query holds:** its `data`. A paginated query holds the whole page, `{ data, meta }`, because you need its `meta.pagination`.
- **Infinite queries** follow `nextCursor`. Only paginated queries have them.
- **Tenant selection.** Use the client’s `tenant` option for organization switching. Each options object captures the selection for its cache key, retries, pages and writes. Recreate options when switching. A manually injected header alone cannot partition the cache. Clear private cache data on account changes.
- **Keys** start with the module ID and the operation's name: `["feedback", "getFeedback", …]`. `queryKey({ id })` is one query's key, and types `setQueryData`. `queryKey()` matches every input of the operation in the selected tenant, and `["feedback"]` the whole module.
- **Invalidation:** a successful mutation marks its module's queries as stale, so those on screen load again. This also happens when you pass your own `onSuccess`. Turn it off with `mutationOptions({ invalidate: false })`. Queries of other modules are yours to invalidate.
- **Signing in or out** changes what every module returns. Use the [session options](#sessions), which drop the previous user's data.
- **Retries:** a query tries again up to 3 times after a lost connection or a server error, and never after a refusal such as `401` or `404`. On a server it doesn't retry. Change the count with `createQueryOptions(api, { retries })`.

## Sessions

`@def9/auth/client` adds options for who is signed in. They work in any UI framework too:

```ts
import { createSessionOptions } from "@def9/auth/client"

export const session = createSessionOptions(q.auth)
```

```tsx
const { data } = useQuery(session.queryOptions()) // { user, roles }, or null for a visitor
const signIn = useMutation(session.signIn())
const signOut = useMutation(session.signOut())
```

- **`signIn()`, `signUp()`, `signOut()` and `completeSetup()`** update the session and drop everything else in the cache, so the next user never sees the last one's data.
- **`expire(queryClient)`** does the same when a call fails with `UNAUTHENTICATED`. Call it from `onError` of the `QueryCache` and the `MutationCache`, to catch sessions that end while the app is open.
- **Passwords** leave TanStack Query's cache as soon as the form closes.

The sample's [web app](../../apps/web/src/router.tsx) uses all of this with TanStack Router. Its route guard loads the session before a page shows.

There is no `@def9/react`. Building the web app needed no React-specific code from Def9, only these options.

## Screens

Modules add their own screens to the [admin](admin.md), which is the only UI Def9 ships. Pages for an app's own users are the app's job, with this client and whatever framework it likes.
