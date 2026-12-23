# How to match part of a word in SQLite and Postgres

Type: research
Status: resolved

## Question

How can one query find records by part of a name or email in both SQLite and Postgres, without a search engine or a required extension?

Cover upper and lower case, accents and non-Latin text, escaping `%` and `_`, matching from the start of a value or anywhere in it, which indexes help each, and what it costs at 10,000 and 1,000,000 rows. Say how Kysely expresses each option. Models use only `text`, `integer` and `real` columns, and their conditions only test for equal values today.

## Answer

Research recommends storing a normalized copy of the searchable text, lowercase and without accents, that the core keeps up to date, and matching any part of it. Whether to do that is for [How record search reaches the modules' data](05-record-search.md) to decide.

- Plain SQL isn't enough. In Def9's columns, both databases fold only A to Z, so `élo` doesn't find `ÉLODIE`.
- With a normalized copy, one `like` condition works on both databases. `%`, `_` and `\` in the search need escaping.
- Matching anywhere, without an index, took about 1 ms at 10,000 rows and 50 to 140 ms at 1,000,000. On Node, SQLite blocks the whole server for that time.
- Sorting such a search by an indexed column took over a second for a rare term at 1,000,000 rows, so the query has to avoid that.
- Matching only the start stays under 1 ms at any size, but `smith` doesn't find `John Smith`.
- Suggested limits: at least two characters and about 10 results. Postgres's `pg_trgm` index can be a documented upgrade that needs no query change.

Measured on Node 26 and Postgres 17 on one computer. Small hosted servers and simultaneous searches weren't tested.

Left to decide: how published modules fill the copy for rows that already exist, and whether there is one copy per field or one for all of them. `ł`, `ø` and `ß` need a small replacement table.

Full findings and sources: [How to match part of a word in SQLite and Postgres](https://github.com/bosquejun/def9/blob/research/admin-search-text-matching/.scratch/admin-search/research/03-text-matching.md).
