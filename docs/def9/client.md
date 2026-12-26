# Client

Every module gets a typed client from its contract, for any UI framework or none.

`@def9/client` has two entries, and neither uses a UI framework:

- **`@def9/client`** makes typed calls with `fetch`. A Vue app, a mobile app, a script or another server can use it.
- **`@def9/client/query`** turns that client into [TanStack Query](https://tanstack.com/query) options, which its React, Vue, Svelte, Solid and Angular packages all accept.

## Calling an app

See [Typed client](../../apps/docs/content/docs/client/index.mdx) for usage.

- **URLs come from the module ID** a contract is keyed by, through `@def9/http/routes`, which the REST adapter shares.
- **Dates** arrive as ISO strings, and the types say so: an output field declared as `z.date()` is a `string` here.
- **Input** is checked by the server, not before sending.
- **Retries:** only an `idempotent` operation is sent again, up to 3 times, when no answer arrived, a proxy couldn't reach the app or the first request is still running. Every try has the same key. An error the app reports is its answer, so it's never retried.
- **Origins:** the pages and the API need to share one. Def9 doesn't send CORS headers. See [Browser requests](security.md#browser-requests).

## Failures

Every failure is a `Def9Error`. `isError()` takes the operation because only the operation knows which codes it declares, so a misspelled code is a type error. See [Handle errors](../../apps/docs/content/docs/client/index.mdx).

### In a form

`formErrors()` returns what a TanStack Form submit validator expects, and the contract's input schema checks the form before it is sent. Leave out `field.handleBlur` unless the form validates on blur. TanStack Form clears the last submit's messages on blur, which moves a button just as someone presses it, so the click misses.

## TanStack Query

`@def9/client/query` makes options instead of wrapping hooks, so TanStack's own documentation applies as written and one entry serves every framework.

- **Tenant selection.** Each options object captures the selection for its cache key, retries, pages and writes. Recreate options when switching. A manually injected header alone cannot partition the cache. Clear private cache data on account changes.
- **Keys** start with the module ID and the operation's name, such as `["feedback", "getFeedback", …]`. `["feedback"]` matches the whole module.
- **Invalidation** covers the mutation's own module, also when you pass your own `onSuccess`. Queries of other modules are the app's to invalidate.
- **Retries:** up to 3 after a lost connection or a server error, never after a refusal, and none on a server. Change the count with `createQueryOptions(api, { retries })`.

## Sessions

`@def9/auth/client` adds options for who is signed in, in any UI framework.

- **`signIn()`, `signUp()`, `signOut()` and `completeSetup()`** update the session and drop everything else in the cache, so the next user never sees the last one's data.
- **`finishProviderSignIn(queryClient, { state, code })`** does it for someone who comes back from [Google or GitHub](auth.md#google-and-github). It's a function, not options, because it runs when the page opens. React may run that twice, so a second call with the same `state` waits for the first.
- **`expire(queryClient)`** does the same when a call fails with `UNAUTHENTICATED`. Call it from `onError` of the `QueryCache` and the `MutationCache`, to catch sessions that end while the app is open.
- **Passwords** leave TanStack Query's cache as soon as the form closes.

The sample's [web app](../../apps/web/src/router.tsx) uses all of this with TanStack Router. There is no `@def9/react`. Building the web app needed no React-specific code from Def9, only these options.

## Screens

Modules add their own screens to the [admin](admin.md), which is the only UI Def9 ships. Pages for an app's own users are the app's job, with this client and whatever framework it likes.
