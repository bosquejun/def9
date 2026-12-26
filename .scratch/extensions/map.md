# Let developers publish modules and extensions

Label: wayfinder:map

## Destination

A written spec, `docs/specs/extensions.md`, that's ready to build from. It lets developers publish their own modules, publish extensions that add to someone else's module on the server and in the admin, and find both in a directory on def9.dev. It has to work for three real extensions: an audit log, plan limits and user profiles.

## Notes

- Domain: `@def9/core` (contracts, the operation pipeline and the app config), `@def9/admin-kit` and `@def9/admin` (screens), `@def9/cli` (`add`, `describe`, `check` and `upgrade`), npm packages and the docs site.
- Skills: grilling and domain-modeling for decisions, prototype for prototype tickets, with impeccable when it's a screen, and research for research tickets.
- Follow [AGENTS.md](../../AGENTS.md), [DESIGN.md](../../DESIGN.md), [the philosophy](../../docs/def9/philosophy.md) and [GLOSSARY.md](../../GLOSSARY.md). Add a term to the glossary when its ticket settles it. The [lexicon](../../docs/def9/lexicon.md) gets its new entries with the spec.
- Settled while charting, on 23 December 2026:
  - An **extension** adds to a module it isn't part of. A standalone feature stays a **module**, whoever publishes it. One package can be both.
  - An extension only uses [the places that are open on every module](issues/05-open-places.md). It never changes how a module works inside.
  - Adding an extension to the config is enough: it says what it extends and where its parts go. The config can turn parts off, and `def9 describe` lists what each extension adds. This changes the rule in [composition.md](../../docs/def9/composition.md) that only the app connects modules.
  - The same API works for code inside an app that is never published.
  - Installing an extension means trusting its code, as with any npm package.
- Try every decision against the three test cases. A place that none of them needs stays closed in the first version.
  - **Audit log:** records every operation in every module, with its own table and page.
  - **Plan limits:** refuses another module's operation, such as inviting an eleventh member on a ten-member plan.
  - **User profiles:** adds fields such as a photo and job title to auth's users, shows them on the user's admin page, and deletes them with the user.
- Plan only. When no tickets are left and **Not yet specified** is empty, write the spec from the decisions. Building it happens afterwards, in its own sessions.
- Built ahead of the spec on 24 December 2026, because the user asked for it: [the declaration](issues/04-declaration.md), and a first version of `before()` that its example needs. [05](issues/05-open-places.md) says what its answer changes in that code. [06](issues/06-operations.md) says what the code does, and is still open. On 25 December 2026 the user asked to start on the directory too. [13](issues/13-directory.md) says what it does.
- [Search the admin from one dialog](../admin-search/map.md) decides how a module adds entries to the admin's search. An extension should add its entries the same way.
- This repository is public, and so are this map and its research branches.
- Starting point on 23 December 2026:
  - `defineConfig({ modules })` accepts any `defineModule()` result, so another author's module should already work, but nobody has tried one. `def9 add` knows only the four official modules, and no docs page covers publishing.
  - A module can add widgets in five places around the admin's pages, or replace the whole layout. It can't add anything to another module's pages.
  - The [operation pipeline](../../packages/def9/src/server/runner.ts) has no place for a step from outside the module, and an operation can only answer with errors it declares.
  - An `extension()` point takes one binding, and only the app's config can give it. Listeners to events come only from the config too. Auth announces no events, so nothing hears that a user was removed.
  - Links between the records of two modules are [designed](../../docs/def9/composition.md#links) but not built.

## Decisions so far

- [How other frameworks let one package add to another on the server](issues/01-server-patterns.md): no single mechanism covers the three test cases, and three narrow places look better than one that can change anything. A limit holds only if the module counts inside its own transaction.
- [How other admin panels let a package add to someone else's pages](issues/02-admin-patterns.md): most open named places, and several repeat the same few on every record's page. Following the install order and letting one failure take down the page are what went wrong elsewhere.
- [How other ecosystems publish, check and list packages](issues/03-publishing-patterns.md): a job that searches npm by keyword is the least work for one person, and reviewing by hand breaks first. One slow author could keep an app from moving to a new Def9 version.
- [How an extension is written and installed](issues/04-declaration.md): an extension is a module that also lists, by name, what it adds to other modules and where. An app installs it like any module, can turn each addition off, and doesn't start when the module or the place is missing.
- [Which places are open on every module, and which its author opens](issues/05-open-places.md): every operation and every record's admin page is open on every module, and in the first version nobody can close one or open another kind. What a module asks the app for is now called a gap.
- [What a published package must declare, and how names stay unique](issues/09-package.md): two keywords, Def9 versions in `peerDependencies`, and a small `def9` block with its type, ID, category and what it extends. The directory lists each module ID once, and an app can't rename a module.
- [What the directory lists, and who gets in](issues/13-directory.md): a weekly job proposes the packages it finds on npm by keyword, with one file each, and that is the only way in. Someone merges it, without reviewing code.

## Not yet specified

- Whether an admin theme or layout can be published as an extension. Today a layout comes from an installed module, and colors from the admin's own options.
- What an extension leaves behind when it's removed. The [rule for modules](issues/04-declaration.md) covers its tables, operations and permissions, but not fields it added to another module's records.
- How an extension works with organizations: turned on for some and not for others, with their data kept apart.
- What the docs teach authors, and what a coding agent gets when it writes or installs an extension.
- How Def9 tests that an extension can't get around permissions, organizations or rate limits by accident.

## Out of scope

- Pages for an app's own customers. They belong to the app.
- A sandbox for extension code. Installing a package means trusting it.
- Accounts, ratings, payments and paid listings in the directory. It's one page on the docs site.
- Copying a module's source into an app with `def9 eject`. It's planned separately, for changes that an extension can't make.
- Adapters for databases, server frameworks and job stores. They have their own contracts in `@def9/core/adapters`. [The directory](issues/13-directory.md) lists them.
