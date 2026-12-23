# Which parts to build the search dialog from

Type: research
Status: resolved

## Question

What should the dialog in `@def9/ui` be built from? The package uses shadcn's `base-mira` style on Base UI 1.9, with React 19 and Tailwind 4.

Compare at least shadcn's command component, cmdk used directly, and Base UI's own Autocomplete or Combobox inside its Dialog. For each, cover:

- results that arrive later from a server, next to ones filtered in the browser
- grouped results, and control over their order
- what a screen reader hears, and where keyboard focus goes
- nested steps, such as picking an action and then a record
- dependencies, bundle size, upkeep, and whether it works under a strict content security policy

## Answer

Research recommends Base UI's Autocomplete, always open, inside Base UI's Dialog, with shadcn's `command` part names and styling but not its code. Nothing was run in a browser or with a screen reader, so [the prototype](08-look-and-behavior.md) has to confirm it.

- shadcn's `base-mira` command still wraps `cmdk`, which brings in Radix beside Base UI and was last released in March 2025. Its open bugs include late results leaving no row highlighted.
- Autocomplete takes groups that are already merged and ordered, so instant and server results mix. It adds about 13 kB gzipped, and `cmdk` about 21 kB.
- Raise `@base-ui/react` to `^1.10.0` first, which keeps the chosen row highlighted when results refresh. What else that upgrade changes in the admin wasn't checked.
- Both should work under the admin's content security policy, if `cmdk`'s own dialog and the default styles of Base UI's `ScrollArea` are avoided.

For the prototype to test:

- ~~**Nested steps.**~~ No longer needed: [entries finish in one step](04-entries.md). Base UI can't move the highlight to the first row when a step changes, so Enter could run the wrong one. The findings give two workarounds. If neither works, fall back to `cmdk`'s list inside our own Dialog.
- **Space in an empty input** runs the highlighted row in 1.10.0, which could start an action by accident.
- **Scrolling by touch on an iPhone** failed inside a Dialog in 1.9.0, and no fix was found in the changelog.

Full findings and sources: [Which parts to build the search dialog from](https://github.com/bosquejun/def9/blob/research/admin-search-dialog-parts/.scratch/admin-search/research/01-dialog-parts.md).
