# What an app page may cache, and who decides

Type: grilling
Status: resolved
Blocked by: 02, 11

## Question

Which results may Next.js keep, and who says so: the page's author, the module's author, or both? One rule is fixed: a cached result never reaches someone who couldn't have loaded it themselves.

- **Who decides:** does an author write `"use cache"` around a call, does the contract say that a query can be shared, or does it take both?
- **Public queries** can be shared by everyone. Only five queries in the official modules are public, billing's plans among them, so most shared data comes from an app's own modules.
- **Everything else** depends on the person, their role, their organization or [a policy](../../../docs/def9/security.md#ownership-policies). Is it never cached, or cached for one person or one organization? Everything that decides access has to be in the key: a person's ID isn't enough when their role can change.
- **Stopping mistakes:** what happens when a cached function calls an operation that needs a signed-in person? It should fail while someone is developing, not only in production. `next build` [misses those that only run on a request](02-cache-in-a-library.md#answer).
- **Losing access:** someone signs out, loses a role or leaves an organization while a copy made for them still exists.
- **Lifetimes:** how long by default, and may a contract suggest one?
- **"Not found" and other errors:** are they cached? Next.js never stores a thrown error, and on a request in production it loses its class and code. It does store a returned one.
- **Keys and tags** are kept as plain text, while [Def9's own cache hashes its keys](../../../docs/def9/caching.md#what-the-core-owns) so that personal data never gets there. A package can hash its tags, but not the key. What may the input of a cached call contain?
- **Shared by copies:** on Vercel, `"use cache"` on a request lives in one copy, and `"use cache: remote"` is shared by a region. Does Def9 recommend the second? A clean build changes every key, unless the app sets `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.
- **Two caches:** a module's `defineCache()` and Next.js's. When does someone use which, and what does [the rule about caching responses](../../../docs/def9/caching.md#what-the-core-owns) say afterwards?

## Answer

The page's author caches with Next.js's own `"use cache"`, for everyone or for one visitor. Every cached result can be cleared. Decided with the developer on 28 December 2026.

```tsx
// For everyone
async function getPlans() {
  "use cache"
  cacheLife("hours")
  return def9.api(billing).asPublic().listPlans()
}

// For one visitor. The page gets `visitor` from `await def9.visitor()`.
async function getProjects(visitor: Visitor) {
  "use cache"
  return def9.api(projects).as(visitor).listProjects()
}
```

- **Who decides:** the page's author, for each function. The contract already says what's safe to share, with `auth: "public"`. There's no new setting.
- **For one visitor:** `def9.visitor()` checks the visitor on every request, outside the cache. It returns their ID, their organization and a fingerprint of their permissions, and all of it is part of the key. So another person never gets the copy, signing out stops its use, and a changed role or organization no longer matches it. The operation still runs all its checks when a copy is made.
- **Every cached result can be cleared.** The developer made this a rule. Def9 tags each result with its module and operation, so the author names nothing. [How soon a cached page shows a change](13-freshness.md) decides what gets cleared and when.
- **Visitor data is fresh** unless the author adds `"use cache"`. A call as the visitor inside a cached function, without passing `visitor`, fails and says why.
- **Lifetimes** come from `cacheLife()`, or else from Next.js's default. Contracts don't suggest any.
- **Errors** aren't cached. Def9 puts the error's code where it survives, so that "not found" still shows the 404 page.
- **The docs warn** about input with personal data or secrets, because the key is plain text, and about free-text search, because every search makes a copy.
- **On Vercel** a visitor's copy usually lives in one copy of the app. The docs mention `"use cache: remote"` for slow queries.
- **`defineCache()`** stays the module's own tool for slow results, on every host framework.

This was run in a small app, built for production with Next.js 16.5.3 and SQLite, with the visitor taken from a plain cookie and a stand-in for the fingerprint. Two people got their own copies, and so did one person in an organization and after a new role. Twelve people at once each saw only themselves. A signed-out visitor got none. Clearing the module's tag renewed the private copies and the prebuilt public page, and a change that nobody announced left the old copy. Not tried: real sessions, the real fingerprint, and Vercel.

Still open: a policy can depend on data in another module, which the fingerprint doesn't cover. Clearing has to.
