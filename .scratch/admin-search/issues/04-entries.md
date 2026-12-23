# What a search entry is, and what an action may do

Type: grilling
Status: resolved
Blocked by: 02

## Question

What kinds of entry are there, and what do we call them and the feature itself? Pages, actions and records are settled as the coverage, but not as terms. "Command" already means something in the `def9` CLI, and `useModuleSearch()` already means the page address.

What may an action do: only open a page, or also run in place, such as switching the theme or signing out? Can it delete, given that every delete asks in `ConfirmDialog`? Can it depend on the open page or record?

## Answer

Decided by the developer on 23 December 2026.

1. **Names.** The feature is **Search**, and everything it can find is a **search entry**: a **page**, an **action** or a **record**. [GLOSSARY.md](../../../GLOSSARY.md) defines them. Don't say "command", which means `def9 build` and the like, or "palette".
2. **An action opens a page or runs on the spot,** and the module declares which, in two separate forms. "New role" opens `/roles/new`. "Use light theme" and "Sign out" run on the spot. Only something that finishes in one step, needs nothing filled in and is easy to undo may run on the spot.
3. **Risky actions stay out.** Search never deletes, removes, revokes or moves money. People find the record, open its page and use the button there, which asks in `ConfirmDialog`.
4. **Entries are the same on every page.** They change only with the person's permissions and the open organization. Actions for the open page stay on that page.
5. **Choosing an entry finishes the job.** There is no second list inside the dialog. The theme becomes three actions, such as "Use dark theme". Every record opens an address in the admin, so a record without one can't be searchable. Choosing an organization opens it.

The fifth decision removes the nested steps that [the research on dialog parts](01-dialog-parts.md) called the weak spot of Base UI's Autocomplete.
