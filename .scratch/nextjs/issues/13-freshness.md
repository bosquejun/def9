# How soon a cached page shows a change

Type: grilling
Status: open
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
