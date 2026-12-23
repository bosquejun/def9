# Search the admin from one dialog

Label: wayfinder:map

## Destination

A written spec, `.scratch/admin-search/spec.md`, and a prototype the developer has approved, for a search dialog in the admin. It finds pages, actions and records, and every module can add its own entries. The feature is built from the spec in its own session.

## Notes

- Domain: `@def9/admin` (the shell), `@def9/admin-kit` (what modules declare), `@def9/ui` (the dialog component) and the official modules' APIs.
- Skills: impeccable and prototype for how it looks and behaves, grilling and domain-modeling for decisions, research for research tickets.
- Follow [AGENTS.md](../../AGENTS.md), [DESIGN.md](../../DESIGN.md) and [GLOSSARY.md](../../GLOSSARY.md). Add a term to the glossary when its ticket settles it.
- Settled while charting, on 23 December 2026: every page in a module's navigation appears by itself, under the same permission and organization rules as the sidebar. Modules declare only extras: actions, record search and other words to match. Each module chooses whether its records are searchable.
- Started as plan only. On 23 December 2026 the developer said "implement", so the feature was built in the checkout, with no spec or prototype.
- This repository is public, and so are this map and its research branches.
- Starting point:
  - `DESIGN.md` asks for a command palette with a visible keyboard shortcut and draws Search in the sidebar. `@def9/ui` has no command component, and no dialog except the confirming one.
  - `defineAdmin()` already holds each page's label, icon, group and rules. `useVisible()` in the admin applies them.
  - A model's conditions only test for equal values, so no module can match part of a name. Billing's customer list is the only official one with a search input, and it needs a whole email or ID.

## Decisions so far

- [Which parts to build the search dialog from](issues/01-dialog-parts.md): Base UI's Autocomplete inside its Dialog, not `cmdk`, if the prototype shows that Space and iPhone scrolling work.
- [How other tools let extensions add to their search](issues/02-extension-patterns.md): plugins declare entries or supply records, and the host owns limits and errors. Check permissions on the server, because two products leaked records through search.
- [How to match part of a word in SQLite and Postgres](issues/03-text-matching.md): matching against a normalized copy of the text works the same on both and needs no index at first. Plain SQL misses accented capitals.
- [What a search entry is, and what an action may do](issues/04-entries.md): an entry is a page, an action or a record. An action opens a page or runs on the spot, never deletes, and finishes in one step, and entries are the same on every page.
- [How record search reaches the modules' data](issues/05-record-search.md): the browser calls each module's list operation with a new `search` input, the core matches a normalized copy it keeps, and results are only what the person could already list.

- [How a module declares its entries](issues/06-declaration.md), [official modules](issues/07-official-modules.md), [look and behavior](issues/08-look-and-behavior.md), [ordering](issues/09-ordering.md) and [the search copy](issues/10-search-copy.md): defaults Claude chose while building, open to change.

## Not yet specified

- What shows before anyone types: recent pages, suggestions or everything. The prototype should make this clear.
- Whether actions can have keyboard shortcuts of their own, and who settles a clash between two modules.
- How the feature is tested: the keyboard check, permissions in the security tests, and a module that fails or answers slowly.
- What the docs teach module authors, and whether `def9 describe` should list a module's entries.

## Out of scope

- Asking an AI from the dialog. It's a separate effort.
- Actions for the open page or record, in the first version. [They stay on the page](issues/04-entries.md), and can be added later.
- Searching the documentation. The docs site has its own search.
- A search box for an app's own end users. This one is for the admin.
- Searching records across all organizations at once. Staff [open the organization first](issues/05-record-search.md).
- A dedicated search engine or index. Record search starts with ordinary database queries.
