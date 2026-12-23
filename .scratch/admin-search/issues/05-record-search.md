# How record search reaches the modules' data

Type: grilling
Status: resolved
Blocked by: 02, 03

## Question

When someone types, how do matching records come back?

- Does the browser call one operation per module, or one admin operation that asks every module on the server? Modules never listen to each other, and the core stays unaware of the admin.
- Does a module reuse its list operation with a `search` input, or declare a separate one? Does `resource()` gain search?
- Does the core's `model()` gain a condition that matches part of a value, and what does it promise on both databases?
- How do permissions, row policies and the open organization limit results? Does staff search reach across organizations?
- What are the limits: shortest query, results per module, rate limit and time allowed?

## Answer

Decided by the developer on 23 December 2026.

1. **Separate requests.** The browser calls one query for each kind of record. Each keeps its own permission check, and one that's slow or fails affects only its own group. There's no admin operation that asks every module.
2. **The list operation gains search.** A module adds an optional `search` input to its list operation, which then serves both Search and the list page. It writes a separate query only when Search needs different rows or fields.
3. **`resource()` gains an option,** such as `search: ["name", "email"]`, which adds that input to the generated list.
4. **The core keeps a normalized copy.** A model declares its searchable fields, and the core keeps them lowercase and without accents in one column per model, matching any part of it. `acm` finds "Acme" and `elo` finds "Élodie".
5. **Results are what the person could already list,** given their permissions, the row policy and the open organization. Staff don't search records across organizations: they find the organization by name, open it, then search.
6. **Limits.** Records are searched from two characters. A request goes out 200 ms after typing stops and cancels the one before it. A group shows five records, and one that hasn't answered after five seconds shows an error. There's no new rate limit.

How the copy is filled and kept is [a ticket of its own](10-search-copy.md). Background: [text matching](03-text-matching.md) and [how other tools do it](02-extension-patterns.md).
