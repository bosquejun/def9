# How cached pages find out about changes made elsewhere

Researched 28 December 2026 from the docs and source code of Next.js 16.5.3, Vercel's docs, and the code of Payload 3.97.0, next-sanity 13.6.1 and Convex 1.52.0. To *clear* a tag is to tell the cache that everything carrying it is out of date. A *copy* is one running instance of the app.

**Ran** means I tried it in a small app with Cache Components on `next start`. **Read** means I only read it. **Inference** marks my own conclusions. Nothing ran on Vercel or in a browser.

## Answer

- **Clearing needs a request.** Server Actions, Route Handlers and `after()` can clear. A timer can't. Depending on what started it, it gets an error, or it gets none and nothing is cleared (ran).
- **A job has two ways around that, and both suit Vercel and one server** (**Inference**). It can run inside a request, or send one to the app's own Route Handler. I ran both on one server. A tag store that the library writes to doesn't suit Vercel (**Inference**), and Vercel's own calls do nothing elsewhere (ran).
- **The call decides who sees the old page.** After `revalidateTag(tag, 'max')`, the next visitor still gets it. After `{ expire: 0 }`, the next visitor waits and gets the new one (ran).
- **On one server, a clear can get lost without any error**, for example when it lands while a prebuilt page is being rebuilt. The page then stays old until the next clear, or until its own lifetime ends (ran).
- **On Vercel, a clear reaches every region within 300 ms** (read). Self-hosted copies don't tell each other (ran).
- **An open tab isn't told**, except the one whose Server Action did the clearing (read).
- **Mostly, the app's author names the tags** (read). Sanity is the exception: its library does it.

## Where clearing works

All ran.

| Called from | `revalidateTag`, `revalidatePath` | `updateTag` | `refresh` |
| --- | --- | --- | --- |
| Server Action | Work | Works | Works |
| Route Handler | Work | Throws | Throws |
| `after()` in a Route Handler | Work | Throws | Throws |
| `after()` in a page | Work | Works, though [the docs](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/updateTag.mdx) only allow Server Actions | Throws |
| A page while it renders, or a cached function | Throw | Throws | Throws |
| A timer that no request started | Throw | Throws | Throws |
| A timer that a request started, after its response | **No error, nothing cleared** | Not tried | Not tried |
| `proxy.ts` | **No error, nothing cleared** | **The same** | **The same** |

- **Why.** The calls only [note the tag on the current request](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/web/spec-extension/revalidate.ts#L227). Next.js clears the caches when that request ends. Without a request there's nowhere to note it. After the request, nobody reads the note.
- **The silent cases are the trap.** A timer remembers the request that created it. So a worker that starts on the first request reports success and clears nothing. One that starts in `instrumentation.ts` gets an error.
- **A Route Handler answers before the clear is done.** With a tag store that took 2 seconds, the response came after 5 ms, and a visitor in between got the old page. A Server Action waited for the store.
- **A Route Handler that fails loses its clears.** They were lost when it threw an error or called `notFound()`. They survived `redirect()` and a returned response with status 500. The [source](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/route-modules/app-route/module.ts#L460-L494) agrees.
- **`revalidatePath` covers one path.** Another page that showed the same cached data stayed old.
- **A package can clear too, even one that Next.js leaves outside its bundle**, as long as a request called it.

## When people see the change

Ran on a page made by the build, and on one that calls the cached function for each request. Both gave the same results.

| Call | Next visitor | The one after |
| --- | --- | --- |
| `revalidateTag(tag, 'max')` | Old | New |
| `revalidateTag(tag, { expire: 5 })`, visited at once | Old | New |
| `revalidateTag(tag, { expire: 0 })` | New, after a wait | New |
| `revalidateTag(tag)`, [deprecated](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/revalidateTag.mdx) | New, after a wait | New |
| `updateTag(tag)` | New, after a wait | New |

- **With `'max'`, nothing is rebuilt until somebody visits** ([read](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/revalidateTag.mdx)). So whoever edits an entry and then opens the page sees the old version, even days later (**Inference**).
- **What Next.js advises.** `'max'` in general, and `{ expire: 0 }` for webhooks and other outside callers [that need the change at once](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/revalidateTag.mdx).

### A tab that's already open

- **Clearing in a Route Handler [doesn't touch it](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/revalidateTag.mdx)** (read). The response carries no sign of the clear (ran).
- **A Server Action tells its own tab.** Its answer carries [one flag, without tag names](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/app-render/action-handler.ts#L204), and the browser [drops its whole cache](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/client/components/router-reducer/reducers/server-action-reducer.ts#L368-L383). `updateTag`, `revalidatePath` and `{ expire: 0 }` sent the flag, and `'max'` didn't. After `updateTag` and `{ expire: 0 }` the answer already held the new data (ran).
- **The browser has a cache of its own** (read). A link can show a prefetched page for [5 minutes by default](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/cacheLife.mdx), and a shorter setting [stops at 30 seconds](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/client/components/segment-cache/cache.ts#L122). Back and forward show the page [however old it is](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/client/components/segment-cache/bfcache.ts#L165). `router.refresh()` or a reload fetches it again.

## How a clear gets lost

All ran on one server, except the last row. None of them tells the caller that the clear was lost.

| What happens | Result |
| --- | --- |
| The data changes and its tag is cleared while a prebuilt page is being rebuilt | The old page is saved as new, and stays |
| The server restarts after the clear, before a visit | The old page is back, and stays |
| A Route Handler fails after clearing | Nothing is cleared |
| `{ expire: 0 }`, then `'max'`, before a visit | The next visitor gets the old page after all |
| A tag contains a comma | The cached function is cleared, its page isn't |
| A tag is too long, or one too many | It never works. The console shows a warning |
| The clear comes before the change is committed (**Inference**) | Like the first row |

- **The first is a known bug**, [open since 1 December 2026](https://github.com/vercel/next.js/issues/102637). Next.js dates a page by [when it was saved](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/incremental-cache/file-system-cache.ts#L630), not by when its rendering began. Two quick saves with a visit in between are enough (**Inference**). One team [clears again a few seconds later](https://github.com/vercel/next.js/issues/102637#issuecomment-7689223395), inside `after()`. That repaired the page here too (ran).
- **The second** happens because cleared tags are [only kept in memory](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/lib/incremental-cache/tags-manifest.external.ts#L10), while pages are on disk.
- **Both only hit prebuilt pages.** Cached data that was read for each request came back new (ran).
- **How long it stays wrong:** until the next clear, or the end of the page's lifetime. That's [15 minutes by default and 30 days with `cacheLife('max')`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/cacheLife.mdx), which Next.js [suggests for CMS content](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/01-getting-started/09-revalidating.mdx).

## Ways around the limits

| Way | Needs | Costs | Fails when |
| --- | --- | --- | --- |
| Run the job inside a request | `after()`, or a schedule that calls a Route Handler | The request's time limit applies | The request is cut off |
| Send a request to the app's own Route Handler | The app's address and a secret | One more request | The address is wrong or the app is down. The job sees that, and can retry |
| Cache handlers that keep tags in a store the library writes to | Both kinds of handler, and a store | A read of the store per visit | The store is down |
| Vercel's functions | A running function on Vercel | [Nothing for the call](https://vercel.com/docs/caching/cdn-cache/purge), rebuilds are billed | Called anywhere else. It does nothing and reports success |
| Vercel's REST API | An access token | The same | [Its own rate limits](https://vercel.com/docs/caching/cdn-cache/purge) are reached |

### A request to the app itself

- **It worked from a timer** (ran), for both kinds of expiry.
- **Next.js's [webhook example](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/backend-for-frontend.mdx) does the same**, but puts the secret in the address, where logs may keep it (**Inference**). A header avoids that.
- **Protected previews on Vercel turn it away**, unless it carries [a bypass secret](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation) (read).

### A tag store that the library writes to

- **Next.js has two caches, with a setting each:** [`cacheHandlers`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/cacheHandlers.mdx) for `'use cache'`, and [`cacheHandler`](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/05-config/01-next-config-js/incrementalCacheHandlerPath.mdx) for whole pages.
- **With both, it worked** (ran). Another process wrote a tag to the store, and every copy followed it, with either kind of expiry.
- **With only `cacheHandlers`, prebuilt pages never noticed** (ran). Next.js [looks for new tags only when it reads a `'use cache'` entry](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/use-cache-wrapper.ts#L3484). With a slow store, one page was even rebuilt from old data, and stayed old.
- **With the store down** (ran), a Route Handler answered 200 and its clears were lost. A Server Action answered 500. Visits failed with a 500, or never got an answer. One page kept hanging after the store was back. Handlers [must catch these errors themselves](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/how-revalidation-works.mdx).
- **It isn't an answer for Vercel (Inference).** Next.js [leaves whole pages to the host](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/response-cache/index.ts#L377) there, so tags in the library's store wouldn't clear them.
- Next.js has [an example for Redis](https://github.com/vercel/next.js/blob/v16.5.3/examples/cache-handler-redis/README.md).

### Vercel's calls

All read, except where marked.

- **`invalidateByTag()` works like `'max'`, `dangerouslyDeleteByTag()` like `{ expire: 0 }`.** They [clear pages and data alike](https://vercel.com/docs/caching/cdn-cache/purge). `getCache().expireTag()` [doesn't reach pages](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package).
- **They [need the running function's context](https://unpkg.com/@vercel/functions@4.0.8/purge/index.js).** Without it they do nothing. That's what happened in a timer away from Vercel: no error, nothing cleared (ran).
- **The REST API works from anywhere**, with a token and [up to 16 tags per call](https://vercel.com/docs/caching/cdn-cache/purge).
- **Inside a Next.js request, `next/cache` already does [the same](https://vercel.com/docs/caching/cdn-cache/purge).** So these calls only help code outside Next.js (**Inference**).

### An undocumented way

Next.js keeps its handlers on [a global symbol](https://github.com/vercel/next.js/blob/v16.5.3/packages/next/src/server/use-cache/handlers.ts#L16). Calling `updateTags()` on them from a timer cleared pages and data on one server (ran). Any release may break it.

## Many copies of the app

- **On Vercel** (read), a clear reaches [every region within 300 ms](https://vercel.com/docs/incremental-static-regeneration). The CDN checks a page's tags on each visit. A clear covers every deployment in the same environment, and replaces a page's HTML and its data for links together.
- **Self-hosted**, a clear [stays in the copy that made it](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/how-revalidation-works.mdx). With two copies, the second kept the old page (ran). A CDN in front [has to be purged separately](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/cdn-caching.mdx) (read).

## Limits

| | Next.js | [Vercel](https://vercel.com/docs/caching/cdn-cache/purge) (read) |
| --- | --- | --- |
| Tags | [128 per `cacheTag()` call](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/03-api-reference/04-functions/cacheTag.mdx) | 128 per cached response |
| Length | 256 characters | 256 bytes |
| Commas | Accepted, but they break pages | Not allowed |
| Clearing | No limit found | Hobby: 50 calls a second per team. Pro: 200. Averaged over 30 seconds |

- **Tags** (ran). A 129th tag still worked, a 130th didn't. Three calls with 100 tags each gave one entry 300 working tags. A tag of 257 characters never worked.
- **Next.js adds tags of its own for the path**, four for `/changelog` (ran). So on Vercel an app has fewer than 128 (**Inference**).
- **Too many calls on Vercel** (read). The cache stays as it was. `invalidateByTag()` throws, but `next/cache` [only logs a warning](https://vercel.com/docs/caching/cdn-cache/purge), so the code can't tell.
- **Many tags in one request** (ran). 1,000 took 7 ms, 20,000 took 0.7 seconds and 50,000 took 4.4 seconds.
- **The real cost comes later** (read). Each page is rebuilt when somebody visits it. After `{ expire: 0 }` that visitor waits, and [Vercel warns of a rush on the database](https://vercel.com/docs/caching/cdn-cache/purge).

## How others do it

All read.

| | Who names the tags | What clears them |
| --- | --- | --- |
| [Payload's website template](https://github.com/payloadcms/payload/blob/v3.97.0/templates/website/src/collections/Posts/hooks/revalidatePost.ts) | The app's author | A hook after each change: `revalidatePath` for the page, `revalidateTag(…, 'max')` for the sitemap |
| [Contentful's blog](https://www.contentful.com/blog/nextjs-cache-components/) and [Vercel's template for it](https://github.com/vercel-labs/template-contentful-next/blob/876075795c080c5885bd863123c3fea48f093457/guide.md) | The app's author, from the entry's ID | A webhook, a Route Handler and `'max'` |
| [Sanity](https://unpkg.com/next-sanity@13.6.1/dist/live/conditions/next-js/index.js) | The library. Sanity's API returns the tags with each result | An open tab hears of the change, [calls a Server Action with `'max'`](https://unpkg.com/next-sanity@13.6.1/dist/live/server-actions/index.js) and refreshes |
| [Convex](https://docs.convex.dev/client/nextjs/app-router/server-rendering) | Nobody. It [doesn't cache on the server](https://unpkg.com/convex@1.52.0/src/nextjs/index.ts) | The browser keeps a live connection |
| [Next.js's guides](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/01-getting-started/09-revalidating.mdx) | The app's author | A webhook and a Route Handler |

What goes wrong:

- **Scripts.** Payload's hooks need an off switch, `disableRevalidate`, which [its seed script](https://github.com/payloadcms/payload/blob/v3.97.0/templates/website/src/endpoints/seed/index.ts) uses.
- **Moved pages.** Payload's hook clears the old address when a post is unpublished, but not when its address changes (**Inference** from the code).
- **New entries.** A tag made from an entry's ID can't clear a list that the entry isn't in yet. Lists need a tag of their own (**Inference**).
- **Nobody there.** Sanity's default needs somebody to have the site open (**Inference**). For instant updates, [its docs](https://www.sanity.io/docs/developer-guides/live-content-guide) add a function that clears on the server.
- **Too early.** Sanity's webhook helper [waits 3 seconds](https://www.sanity.io/docs/nextjs/validating-sanity-webhooks-nextjs), because the change may not be readable yet.

## What it means for Def9

All **Inference**. The choices are still open.

- **App pages, the REST API, the admin and webhooks can clear.** They all arrive in a request. Def9's API [turns errors into responses](../../../packages/http/src/rest/dispatch.ts) instead of throwing them, so its clears survive.
- **The worker is the gap, and it would fail silently.** Queuing a job [sets a timer](../../../packages/def9/src/jobs/queue.ts) inside the request that queued it. A small stand-in for that queue reported success, and the page stayed old (ran). Event listeners run as jobs too.
- **The evidence favors ways that work in both places:** run jobs inside a request, or let the worker send one to the app's own route. A stored clear, like a queued job, could be retried.
- **Editing an entry and then opening the public page** shows the new version on the first visit only with `{ expire: 0 }`.
- **If Def9 named the tags**, it could rule out commas, long names and forgotten lists. It knows the module and the record's ID.
- **A prebuilt page can be wrong for its whole lifetime,** because clears do get lost. So that lifetime has to be one the app can live with. A second clear a few seconds later covers the rebuild bug.

## What I didn't check

- **Vercel itself:** the 300 ms, the limits, and whether many tags in one request count as one call.
- **The rebuild bug on Vercel.** [Another reporter asked](https://github.com/vercel/next.js/issues/102542) and got no answer.
- **Whether a copy on Vercel that keeps `'use cache'` results in memory** hears of a clear made by another copy.
- **A real browser.** What I say about open tabs comes from the docs and the source.
- **Apps without Cache Components, and the Edge runtime.**
- **Def9's own worker and API inside Next.js.**
- **`'use cache: remote'`, `'use cache: private'` and `next dev`.**
- **Contentful's own webhook docs.** Their site refused my requests.
