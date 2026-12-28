# How soon a cached page shows a change

Type: grilling
Status: resolved
Blocked by: 03, 12

## Question

After someone changes data, when is the next visitor sure to see it? The test: someone edits a changelog entry in the admin, then opens the public page.

- **The promise:** at once, within seconds, or when the copy's lifetime ends? After `'max'`, which Next.js recommends, [the next visitor still gets the old page](03-changes-from-elsewhere.md#answer). After `{ expire: 0 }` they wait for the new one. Is it the same for a change from an app page, the API, the admin, a webhook and a job?
- **Which copies to clear:** by module, operation, record or organization? For a [resource](../../../docs/def9/contract.md#resources) Def9 could work it out. For other operations, does the contract say which mutations change what a query returns?
- **Changes without an operation:** jobs and webhooks write through services. A webhook arrives in a request, so it can clear copies. A job [can't, and gets no error](03-changes-from-elsewhere.md#answer), unless it runs inside a request or sends one. Which of the two, and what if an author forgets?
- **Names:** a tag holds up to 256 characters, no commas, and one call takes 128. Does Def9 name the tags, so that nobody has to know?
- **Across modules:** a page often shows data from several, and one module's operation can change what another one returns.
- **The person who made the change** expects to see it at once. May everyone else wait? Next.js has [an open bug](https://github.com/vercel/next.js/issues/100345) that can show them the old data once.
- **When clearing fails:** how wrong can a page be, and for how long? Vercel's free plan refuses more than [50 calls a second](https://vercel.com/docs/caching/cdn-cache/purge#purge-rate-limits), for all of a team's projects together, and then the old page stays. Next.js only logs a warning, so Def9 can't notice.
- **When a clear gets lost:** on one server that happens when it lands during a rebuild, or when the server restarts before the next visit. Does Def9 clear twice, ask for short lifetimes, or accept it?
- **Neutral words:** the same facts in a contract could help TanStack Query in the browser, and other host frameworks later. What are they called?

## Answer

The next person to open the page gets the new version, and Def9 does the clearing. Decided with the developer on 28 December 2026.

- **When:** the next visitor waits for the new page, through `{ expire: 0 }`. Nobody gets the old one once more, so an admin sees their own edit.
- **How much:** everything cached from the module that changed, as [the client](../../../docs/def9/client.md#tanstack-query) does today. A change inside an organization clears that organization's copies and the public ones, not those of other organizations.
- **Across modules:** a result carries the tags of every module that its operation called, and of those whose data decided access. A change in any of them clears it.
- **What sets it off:** a module that changed its data, whether through a page, the API, the admin, a webhook or a job. The core notices writes through its models, so a job that only read clears nothing. A mutation always clears, because it may have changed something outside the database.
- **Jobs** can't clear a page themselves. After one that wrote, Def9 sends a protected request to the app's own Route Handler. When the job already runs inside a request, it clears there. [How background jobs run](19-jobs.md) decides which one happens where.
- **Changes that Def9 can't see,** such as an edit in the database or a service's own Kysely query, need one call by the app, such as `def9.clear(changelog)`. It works in a page's action, a route, a job and a script.
- **A lost clear** is accepted. The page's lifetime is the limit: by default Next.js renews a page after 15 minutes, starting with the first visit after that, which still gets the old one. The docs warn about `cacheLife("max")`.
- **Open tabs** don't hear about a change until the person navigates or reloads. Live updates aren't part of this.
- **Names:** Def9 names the tags, and nobody has to know them. Contracts say nothing about clearing, so there are no new words for it.

Clearing a module's tag from a Route Handler was run for [the caching decision](12-caching.md#answer). Noticing writes in the core, tags for nested calls and organizations, and the request after a job are new, and nothing of them was run.
