# What an app page may cache, and who decides

Type: grilling
Status: open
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
