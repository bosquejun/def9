# How the search copy is filled and kept

Type: grilling
Status: resolved
Blocked by: 05

## Question

[Record search](05-record-search.md) matches a normalized copy of a model's searchable fields, in one column. How does that column stay right?

- How do rows that already exist get filled, when a published module's migrations use only Kysely's builder and normalizing is JavaScript?
- What happens when an app or a module upgrade changes which fields are searchable, or how text is normalized?
- Do writes that skip `model()` matter?
- How are `ł`, `ø` and `ß` folded, and how is one field's end kept from matching the next one's start?
- How does a term with `%`, `_` or `\` get escaped, and how are results ordered without the slow case the [research](03-text-matching.md) found?

## Answer

Decided by Claude while implementing, on 23 December 2026, for the developer to change. Not discussed.

One `searchText` column: NFKD without marks, lowercase, a few letters that don't decompose mapped by hand, fields joined by a newline. `model()` keeps it on create and update. Rows with NULL are filled at app start, 500 at a time, and a migration refills by setting NULL. The slow sorted-search workaround from the research isn't done.
