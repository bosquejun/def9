# Matching part of a name or email on SQLite and Postgres

Researched on 23 December 2026. **Measured** means run for this note; [Method](#method) says how. Other claims link to their source.

## Summary

- **Store a normalized copy of the searchable text, and match against that.** Neither database folds more than A to Z in Def9's columns, so `ÉLODIE` doesn't match `élo` with plain SQL on either one.
- **The same condition then works on both:** `"searchText" like ? escape '\'`, with the search term normalized by the same JavaScript function, its `\`, `%` and `_` escaped, and `%` on each side.
- **Matching anywhere needs no index at first.** Reading every row took about 1 ms for 10,000 rows and 50 to 140 ms for 1,000,000. On SQLite that time blocks the whole Node process.
- **Never sort such a query by an indexed column.** Both databases then walk the sort index row by row. A rare term took over 1 second at 1,000,000 rows, against about 0.1 seconds or less with a plain sort.
- **Prefix matching stays under 1 ms at any size** with an ordinary index on the normalized column, but `smith` won't find `John Smith`.
- **For large tables, add a trigram index as an option:** `pg_trgm` on Postgres, which needs no change to the query, or FTS5 on SQLite, which needs a second table.

## Where Def9 stands

- Conditions test [equality or membership](../../../packages/def9/src/data/conditions.ts). Each adapter turns them into SQL in its own `conditions.ts`: [SQLite](../../../packages/databases/sqlite/src/conditions.ts), [Postgres](../../../packages/databases/postgres/src/conditions.ts).
- The SQLite adapter uses [`node:sqlite`](../../../packages/databases/sqlite/src/connection.ts) on both Node and Bun. It doesn't use `bun:sqlite`.
- Bun ships its own SQLite on Linux and Windows but uses [Apple's build on macOS](https://bun.com/docs/runtime/sqlite), so options can differ there. The builds tested here were 3.54.1 on Node 26 and 3.54.0 on Bun 1.4 (macOS). Both include FTS5 with its trigram tokenizer (measured).
- Postgres tests run on [`postgres:17-alpine`](../../../scripts/postgres-server.mjs).
- The Postgres adapter creates every `text` column as [`text collate "C"`](../../../packages/databases/postgres/src/plugin.ts). This decides most of what follows.
- Schema checks [leave out indexes on expressions](../../../packages/databases/sqlite/src/tables.ts), on both databases. A model can only declare indexes on plain columns.

## Upper and lower case

Each cell was measured or follows directly from one that was.

| Test | SQLite | Postgres, `collate "C"` | Postgres, database's locale |
| --- | --- | --- | --- |
| `JOHN` matches `joh` | Yes, `like` | Only `ilike` | Only `ilike` |
| `ÉLODIE` matches `élo` | No | No, even `ilike` | Yes, `ilike` |
| `ИВАН` matches `иван` | No | No, even `ilike` | Not tested |
| `lower('ÉA')` | `Éa` | `Éa` | `éa` |
| `東京太郎` matches `太郎` | Yes | Not tested | Not tested |

- SQLite's `like` [knows upper and lower case for ASCII only](https://www.sqlite.org/lang_expr.html#like), and so does [`lower()`](https://www.sqlite.org/lang_corefunc.html#lower). The ICU extension changes both, but it isn't in either build tested here.
- Postgres's `C` collation treats [only A to Z as letters](https://www.postgresql.org/docs/17/collation.html). `ilike` and `lower()` follow the column's collation.
- Plain `like` is case-sensitive on Postgres and not on SQLite, so the same query on raw text gives different answers. On text that is already lowercase, they agree.
- Postgres 17 can fold all of Unicode per query with [`collate "pg_c_utf8"`](https://www.postgresql.org/docs/17/collation.html): `ИВАН` then matched `иван` (measured). SQLite has no equivalent, and it still doesn't handle accents.
- [`citext`](https://www.postgresql.org/docs/17/citext.html) is Postgres-only, follows the database's locale, and doesn't remove accents.

## Accents and other scripts

Neither database removes accents without an extension. Postgres has [`unaccent`](https://www.postgresql.org/docs/17/unaccent.html). SQLite's FTS5 trigram tokenizer has [`remove_diacritics`](https://www.sqlite.org/fts5.html#the_trigram_tokenizer), but setting it stops the index from serving `like`.

JavaScript can do the same work for both:

```ts
const fold = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
```

Measured, with the same output on Node and Bun:

| Input | Stored | Note |
| --- | --- | --- |
| `Élodie` | `elodie` | |
| `İstanbul` | `istanbul` | |
| `ＡＢＣ` | `abc` | Full-width letters |
| `Ὀδυσσεύς` | `οδυσσευς` | The final `ς` stays different from `σ` |
| `ИВАН Й` | `иван и` | `й` becomes `и`, on both sides of the match |
| `Łódź Øre` | `łodz øre` | `ł` and `ø` aren't accented letters in Unicode, so `lodz` doesn't match |
| `Straße` | `straße` | Doesn't match `strasse` |
| `東京`, `ガ`, `हिन्दी` | Unchanged | |

Remove only `U+0300` to `U+036F`. Removing every combining mark (`\p{M}`) would also remove vowel signs from Hindi and turn `ガ` into `カ`. A small replacement table for `ł`, `ø`, `đ` and `ß` would cover the common gaps.

## Escaping `%` and `_`

- Escape the term with `term.replace(/[\\%_]/g, "\\$&")`, after folding it.
- Always write `escape '\'`. Postgres [uses a backslash by default](https://www.postgresql.org/docs/17/functions-matching.html#FUNCTIONS-LIKE), but SQLite has [no escape character unless the query names one](https://www.sqlite.org/lang_expr.html#like).
- With the clause, `%\%\_%` matched `50%_a` and not `50xya` on both (measured).
- `instr()` on SQLite and `strpos()` on Postgres need no escaping. They ran at about the same speed, but the names differ, so they need separate code in each adapter.
- SQLite refuses very long patterns. The [default limit is 50,000 bytes](https://www.sqlite.org/limits.html), so cap the length of the term in the contract.

## Prefix or anywhere

**Prefix.** On both, a range on the normalized column uses an ordinary index:

```sql
where "nameSearch" >= 'jo' and "nameSearch" < 'jo' || U+10FFFF
```

- This works because SQLite's default collation and Postgres's `C` both [sort by bytes](https://www.postgresql.org/docs/17/collation.html).
- `like 'jo%'` on Postgres uses the same index. [`text_pattern_ops` is only needed outside the `C` locale](https://www.postgresql.org/docs/17/indexes-opclass.html), and [the planner checks the index's collation](https://github.com/postgres/postgres/blob/REL_17_STABLE/src/backend/utils/adt/like_support.c), so Def9's columns never need it.
- `like 'jo%'` on SQLite [needs a `nocase` index](https://www.sqlite.org/optoverview.html#the_like_optimization). With an ordinary index it reads every row (measured). `glob` or the range avoids that.
- `ilike 'jo%'` can't use a B-tree index on Postgres [when the pattern starts with a letter](https://www.postgresql.org/docs/17/indexes-types.html#INDEXES-TYPES-BTREE).

A prefix misses last names, the domain of an email address, and `Acme` in `The Acme Company`.

**Anywhere.** A pattern that starts with `%` can't use a B-tree range on [SQLite](https://www.sqlite.org/optoverview.html#the_like_optimization) or [Postgres](https://www.postgresql.org/docs/17/indexes-types.html#INDEXES-TYPES-BTREE). The database reads rows until it has enough matches, or all of them.

**Start of any word.** A second table with one row per word, indexed by word, gives fast matching for `smith` with ordinary indexes on both. It costs far more storage and extra writes for each change, and still misses `son` in `Johnson`.

## Comparison

Times are measured medians for the first 10 results. "Rare" means one match in the table.

| Option | Finds | Extra index or table | SQLite 10k | SQLite 1M | Postgres 10k | Postgres 1M |
| --- | --- | --- | --- | --- | --- | --- |
| Raw `like` / `ilike` on name and email, rare | Anywhere, A to Z only | None | 1.1 ms | 124 ms | 2.5 ms | 253 ms |
| **Normalized column, `like '%…%'`, rare** | Anywhere, all scripts | None | 1.0 ms | 106 ms | 1.1 ms | 103 ms |
| The same, common term, sorted | Anywhere, all scripts | None | 1.3 ms | 137 ms | 1.4 ms | 49 ms |
| The same, rare, sorted by an *indexed* column | Anywhere, all scripts | Index on the sort column | 3.9 ms | **1,027 ms** | 1.2 ms | **1,142 ms** |
| Normalized column, range | Start of the value | B-tree | Under 0.1 ms | Under 0.1 ms | 0.3 ms | 0.3 ms |
| Table of words, rare | Start of any word | Table and key | Under 0.1 ms | Under 0.1 ms | 0.4 ms | 0.4 ms |
| Table of words, two letters, sorted | Start of any word | Table and key | 0.1 ms | 25 ms | 0.5 ms | 16 ms |
| Trigram index, rare | Anywhere, 3 or more characters | FTS5 or `pg_trgm` | Under 0.1 ms | 0.1 ms | 0.3 ms | 0.3 ms |

Postgres times include a round trip of about 0.3 ms to a local container. It used parallel workers for the sorted queries at 1M, which is why those are faster than the unsorted one.

Space and build time at 1,000,000 rows, measured. The table itself was about 400 MB.

| Structure | SQLite | Postgres |
| --- | --- | --- |
| Index on the normalized name | 26 MB, 0.4 s | 36 MB, 0.2 s |
| Index on name and email together | 59 MB, 0.5 s | 74 MB, 0.3 s |
| Trigram index on name and email | 65 MB, 14 s (`detail=none`) | 86 MB, 6 s |
| Table of words | 207 MB, 20 s | 588 MB |

### What holds on any machine

- Matching anywhere costs time in proportion to the number of rows. A prefix, word or trigram lookup barely grows with the table.
- The worst case for a scan is a term with few or no matches. A common term without a sort stops early, in under 0.5 ms.
- Sorting removes that early stop, unless the sort column is indexed. Then common terms are fast and rare ones are about ten times slower than a plain scan.
- Neither planner avoids that trap. It assumes matches are spread through the index. Sorting by an expression, `order by "name" || ''`, turned 1,021 ms into 106 ms on SQLite and 1,142 ms into 47 ms on Postgres. On SQLite, sorting by the indexed normalized column itself also avoids it (62 ms), but on Postgres it doesn't (1,281 ms).
- [`node:sqlite` runs synchronously](https://nodejs.org/api/sqlite.html#class-databasesync), so a 100 ms search stops every other request for 100 ms. On Postgres it holds one connection.

## Indexes that help

| Index | Helps | Limits |
| --- | --- | --- |
| Ordinary index on a normalized column | Prefix, both databases | Not matching anywhere |
| `collate nocase` index | Prefix `like` on SQLite | A to Z only, SQLite only |
| `lower(name)` [on SQLite](https://www.sqlite.org/expridx.html) or [on Postgres](https://www.postgresql.org/docs/17/indexes-expressional.html) | Prefix on `lower(name)` | A to Z only in Def9's columns, and Def9's schema checks don't see it |
| `text_pattern_ops` | Prefix `like` outside the `C` collation | Not needed in Def9 |
| [`pg_trgm`](https://www.postgresql.org/docs/17/pgtrgm.html) GIN index | `like` and `ilike` anywhere | Extension; see below |
| [FTS5 trigram](https://www.sqlite.org/fts5.html#the_trigram_tokenizer) | `like` and `glob` anywhere | Second table; see below |

### `pg_trgm` as an option

- It's a [trusted extension](https://www.postgresql.org/docs/17/pgtrgm.html), so a user with `CREATE` on the database can install it without being a superuser.
- [Amazon RDS](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html), [Google Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/extensions), [Azure](https://learn.microsoft.com/en-us/azure/postgresql/extensions/concepts-extensions-versions), [Neon](https://neon.com/docs/extensions/pg-extensions), [Supabase](https://supabase.com/docs/guides/database/extensions), [Render](https://render.com/docs/postgresql-extensions) and [Heroku](https://devcenter.heroku.com/articles/heroku-postgres-extensions-postgis-full-text-search) list it.
- The query doesn't change. Once the index existed, Postgres used it for the same `like` (measured).
- A term too short to give a trigram [reads the whole index](https://www.postgresql.org/docs/17/pgtrgm.html). In the test, Postgres chose to scan the table for two letters.
- It splits words by the **database's** locale, not the column's. In a database created with the `C` locale, `東京太郎` gave no trigrams at all, and `élodie` lost its first letter (measured). Results stay correct, because Postgres checks each row, but those searches can't use the index well.

### FTS5 as an option

- Both runtimes tested have it. [Node's build enables it](https://github.com/nodejs/node/blob/v24.0.0/deps/sqlite/sqlite.gyp), and so do [Cloudflare D1](https://developers.cloudflare.com/d1/sql-api/sql-statements/) and [Turso](https://docs.turso.tech/features/sqlite-extensions).
- It's a virtual table that [the app must keep in step](https://www.sqlite.org/fts5.html#external_content_tables), usually with triggers, and the query must join it. This is a larger change than on Postgres.
- Terms under three characters [read the whole index](https://www.sqlite.org/fts5.html#the_trigram_tokenizer).

## The stored column

**For:** one meaning on both databases, plain `text` that fits the migration rules, one condition to test, and any later index goes on it.

**Against:**

- Def9 has to fill it on every `create` and `update`. A write that changes only the name also needs the current email, if one column holds both. One normalized column per field avoids that.
- SQL run outside Def9 can leave it out of date.
- Existing rows need filling in JavaScript, in batches, in the migration. A generated column can't do it, because `lower()` only folds A to Z.
- Changing the folding rule, or a new Unicode version in the runtime, means filling it again.

If one column holds several fields, join them with a newline, so a term can't match across two of them.

The column holds personal data too, so leave it out of API responses and logs, as you would the originals.

## How Kysely expresses each option

Checked by compiling each with Kysely 0.29.9, the locked version, for both databases.

| Option | Kysely |
| --- | --- |
| Match with escaping | ``where(sql`${sql.ref("searchText")} like ${pattern} escape '\\'`)`` |
| Prefix range | `where("nameSearch", ">=", q).where("nameSearch", "<", q + "\u{10ffff}")` |
| `ilike` | `where("name", "ilike", pattern)`. It compiles for SQLite too, where it fails |
| Ordinary index | `createIndex("i").on("users").column("nameSearch")` |
| Index with a collation or expression | ``.column(sql`"name" collate nocase`)`` or ``.column(sql`lower("name")`)`` |
| Trigram index on Postgres | ``.using("gin").column(sql`"searchText" gin_trgm_ops`)`` |
| FTS5 table | Raw `sql`, since there is no builder for virtual tables |

`like` is [an ordinary operator](https://github.com/kysely-org/kysely/blob/v0.29.9/src/operation-node/operator-node.ts) with no place for `escape`, so that part needs `sql`. The adapters already build conditions that way.

## Recommendation

1. Normalize in the core with one function, used for both the stored text and the search term.
2. Let a model name its searchable text fields. Def9 keeps the normalized copy.
3. Add one new kind of condition, "contains", next to equality and membership. Both adapters write the same `like … escape '\'`.
4. Ask for at least two characters, cap the length, wait for a pause in typing, and return about 10 results.
5. Sort by an expression, or sort the few results in JavaScript. Don't pass an indexed `orderBy` with "contains".
6. Ship without a search index. That's comfortable at 10,000 rows. At 1,000,000 it's usable on Postgres, but on SQLite each search holds up the server for about 0.1 seconds.
7. Document the `pg_trgm` index as an optional upgrade. Leave FTS5 and the table of words until someone needs them.

In a tenant's own model, the tenant condition narrows the rows first when an index starts with `tenantId`, so the scan covers one tenant, not the table.

If the search must stay fast at any size on both databases without an extension, use the table of words, and accept that it only matches the start of each word.

## What I couldn't verify

- Speed with a cold cache, a slow disk, a small hosted server, or many people searching at once. Everything here was warm and one query at a time.
- Postgres versions other than 17, and any hosted Postgres. The provider lists show that `pg_trgm` is offered, not that I installed it there. [Postgres 18 adds `casefold()` and a `pg_unicode_fast` collation](https://www.postgresql.org/docs/18/release-18.html), which don't change the answer, because SQLite has neither.
- Railway and Fly.io's support for `pg_trgm`. I found no list naming it on the Railway page I read, and didn't check Fly.io.
- Bun's own SQLite on Linux and Windows. Only Bun on macOS was tested.
- What keeping a trigram index or table of words costs on each write. Only building them was timed.
- The tenant advice above. It follows from how indexes work and wasn't measured.
- Whether real names behave like the made-up ones.

## Method

- **Data:** 10,000 and 1,000,000 made-up people with a name, an email address, both normalized, a timestamp and 150 characters of padding. One planted row is the "rare" match. No real data.
- **SQLite:** a file database through `node:sqlite`, version 3.54.1, on Node 26, after `analyze`. The sort trap was run again on Bun with the same result: 1,202 ms against 119 ms.
- **Postgres:** version 17.12 in the image the tests use, with data in memory and `fsync` off, after `vacuum analyze`, through `pg`. The container was removed afterwards.
- **Times:** the median of 15 runs in one process on one laptop, or 9 for the SQLite sort comparison. Compare them with each other, not with your server.
