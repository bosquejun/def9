# How a module declares its entries

Type: grilling
Status: resolved
Blocked by: 04, 05

## Question

What does a module author write to add actions, record search and other words to match? Settle the shape in `defineAdmin()`: its key, its Zod schema, and how `requires`, `staffOnly` and `inTenant` apply.

- [Actions](04-entries.md) either open a page or run on the spot. How is each written, and does the code of one that runs load only when it is chosen?
- How does an action that runs say that it worked or failed?
- Can a module's own page open the dialog?
- [Record search](05-record-search.md) calls a query with a `search` input. How does a module name it, say what each row shows and give its address? Does a `resource()` with `search` appear in Search without being declared, and does a generated screen get a "New" action?
- What does an app with a custom layout (`shellModule`) use to open search, since it has no default sidebar?

## Answer

Decided by Claude while implementing, on 23 December 2026, for the developer to change. Not discussed.

`defineAdmin({ search: { actions, records } })`, and `keywords` on nav items.

- An action has a `label`, and either `to` (with `area`) or `run`, a lazy loader that receives the module's `api` and `signedOut()`. A failure shows as a toast.
- A record source names a query that takes `search`, and `row()` says what each result shows and opens.
- `requires`, `staffOnly` and `inTenant` work as on nav items. A record source takes the permission and scope from its operation.
- A `resource()` with `search` appears by itself, with a "New" action when it can create.
- Nothing lets a module's page or a custom shell open the dialog yet.
