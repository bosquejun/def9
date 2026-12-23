# What the admin search dialog should be built from

Checked on 23 December 2026 against `cmdk` 1.1.1, `@base-ui/react` 1.10.0 and shadcn's `base-mira` registry. The repository's lockfile still has `@base-ui/react` 1.9.0.

## Summary

**Build it from Base UI's Autocomplete, inline, inside Base UI's Dialog.** Copy the part names and styling of shadcn's `command`, but not its `cmdk` code. Raise `@base-ui/react` to `^1.10.0` first.

- shadcn's `command` for Base UI styles is still a wrapper around `cmdk`. Choosing it means choosing `cmdk`.
- `cmdk` brings 16 `@radix-ui` packages, even if only its list is used. It has had no release since March 2025, and its open bugs hit exactly what this dialog needs: late server results and screen reader output.
- Autocomplete takes a ready-made list of groups, so the admin decides what matches and in what order. It also has a live region for "Searching…" and "No results".
- All three can work under the admin's content security policy. `cmdk`'s own dialog can't lock scrolling under it.
- The main gap in Base UI is nested steps. It has no "highlight the first item now" call, so each step needs a small workaround, which should be prototyped first.

| | shadcn `command` (`base-mira`) | `cmdk` directly | Base UI Autocomplete in Dialog |
|---|---|---|---|
| What it is | Styled `cmdk` in a Base UI Dialog | List and filter, plus a Radix dialog | Parts from a package we already use |
| Server results beside local ones | Same as `cmdk` | Turn filtering off and do it yourself. Late results may leave nothing highlighted | Pass the merged groups as `filteredItems`. A chosen row stays highlighted when results arrive |
| Groups and order | Same as `cmdk` | Reorders the page's elements by score unless filtering is off | Renders the order it is given |
| Screen reader | Same as `cmdk` | Active row can be missing or wrong. No live region | Active row, group names, polite `Status` and `Empty` |
| Focus on opening | Base UI Dialog | Radix Dialog, or whichever dialog you wrap it in | Base UI Dialog |
| Nested steps | Same as `cmdk` | Documented pattern | Possible, but needs a workaround |
| Radix | Yes | Yes | No |
| Added to `@def9/ui`, gzipped | About 21 kB | About 21 kB | About 13 kB |
| Latest release | Registry, no version | 14 March 2025 | 18 December 2026 |
| Strict CSP | Works | List works. `Command.Dialog` tries to add a blocked `<style>` | Works without `ScrollArea` |

Combobox shares Autocomplete's engine, but it remembers a selected value. Base UI says to use it [only when the selection should be remembered](https://base-ui.com/react/components/autocomplete#usage-guidelines). A search dialog runs something and closes, so Autocomplete fits.

## 1. shadcn's `command`

- The `base-mira` version [lists `cmdk` as a dependency and imports `Command` from it](https://ui.shadcn.com/r/styles/base-mira/command.json). It also needs shadcn's `dialog` and `input-group`, which `@def9/ui` doesn't have.
- Its dialog is [the Base UI one](https://ui.shadcn.com/r/styles/base-mira/dialog.json), so Radix's dialog code ships but never runs.
- `CommandDialog` puts its hidden title and description [outside `DialogContent`](https://ui.shadcn.com/r/styles/base-mira/command.json). From the source, they stay in the page even while the dialog is closed. Move them inside if any of this is copied.
- An [open pull request](https://github.com/shadcn-ui/ui/pull/12829) moves the Base UI version to Autocomplete and keeps the same nine exports. It comes from an outside contributor and has no maintainer reply. It shows the approach works, but not that shadcn will adopt it.
- shadcn has a Base UI [`combobox`](https://ui.shadcn.com/r/styles/base-mira/combobox.json), but its list opens in a floating popup. No `autocomplete` item exists in `base-mira` (the registry address returns 404).

Everything in the next section applies here too.

## 2. `cmdk` directly

**Server and local results.** By default it filters and sorts everything itself. The switch, [`shouldFilter={false}`](https://github.com/dip/cmdk/blob/v1.1.1/README.md#L133-L147), covers the whole menu, so [mixing local and server items](https://github.com/dip/cmdk/issues/267) means filtering the local ones by hand. When items load late, the first one [isn't always highlighted](https://github.com/dip/cmdk/issues/280). A [fix](https://github.com/dip/cmdk/pull/354) has been open since April 2025.

**Groups and order.** Its sort [moves elements in the page directly](https://github.com/dip/cmdk/blob/v1.1.1/cmdk/src/index.tsx#L368-L426). Order [isn't restored when the search text is deleted](https://github.com/dip/cmdk/issues/264). With filtering off, items stay in the order React renders them.

**Screen reader.** The input is a [`combobox`](https://github.com/dip/cmdk/blob/v1.1.1/cmdk/src/index.tsx#L810) and focus stays in it. The active row is announced through `aria-activedescendant`, which is [missing at first and can later name the wrong row](https://github.com/dip/cmdk/issues/413), so Enter may run something other than what was read out. "No results" has [`role="presentation"`](https://github.com/dip/cmdk/blob/v1.1.1/cmdk/src/index.tsx#L903) and no live region, and it [fails an axe rule](https://github.com/dip/cmdk/issues/417) in the documented position.

**Nested steps.** This is its best point. The README has a [pages pattern](https://github.com/dip/cmdk/blob/v1.1.1/README.md#L291-L340), with Escape or Backspace to go back.

**Dependencies.** Yes, it pulls in Radix. It [depends on four `@radix-ui` packages](https://registry.npmjs.org/cmdk/1.1.1). A clean install resolved to 16 of them, plus `react-remove-scroll` and its helpers. Bundlers [can't drop the unused dialog](https://github.com/dip/cmdk/issues/420), even when only the list parts are imported. Our own bundle below confirms this.

**Upkeep.** The [last release](https://registry.npmjs.org/cmdk) was 14 March 2025 and the [last commit](https://github.com/dip/cmdk/commits/main) 29 October 2025. The repository isn't archived, but [a question about whether it is dead](https://github.com/dip/cmdk/issues/410) has had no answer since July 2026. It has 92 open issues and pull requests.

**Keyboard.** [`vimBindings` is on by default](https://github.com/dip/cmdk/blob/v1.1.1/cmdk/src/index.tsx#L200) and takes Ctrl+K as "up". Turn it off if Ctrl+K should close the dialog on Windows and Linux.

## 3. Base UI Autocomplete inside Dialog

The [`inline`](https://base-ui.com/react/components/autocomplete#root) prop renders the list in place, without a floating popup. Its source has [explicit support for sitting inside a Dialog](https://github.com/mui/base-ui/blob/v1.10.0/packages/react/src/combobox/root/AriaCombobox.tsx#L1012-L1022).

Base UI used to document a command palette built this way. It [removed the demo in October 2026](https://github.com/mui/base-ui/pull/5636), because product-specific demos looked like official support. An [open pull request](https://github.com/mui/base-ui/pull/6571) would restore it, and contains a [full current example](https://github.com/mui/base-ui/blob/bc70283ea3519da7faf3c39cb12a78e94a5633b7/docs/src/app/%28docs%29/react/components/autocomplete/demos/command-palette/tailwind/index.tsx). The props are documented and released, but the palette itself isn't a supported component.

**Server and local results.** [`filteredItems`](https://base-ui.com/react/components/autocomplete#root) replaces the built-in filter. Filter pages and actions with `Autocomplete.useFilter()`, add the server's groups, and pass the result.

- Version 1.10.0 [keeps a keyboard or pointer highlight on its item](https://github.com/mui/base-ui/pull/6376) when results refresh. This is the reason to require 1.10.0.
- Autocomplete compares items [by identity](https://github.com/mui/base-ui/blob/v1.10.0/packages/react/src/autocomplete/root/AutocompleteRoot.tsx#L145-L152) and doesn't let you supply a comparison. Item objects must therefore stay the same between renders, or the highlight may land on another row.
- Put local groups first, so late records don't push rows away from the pointer.

**Groups and order.** Items are [an array of groups](https://base-ui.com/react/components/autocomplete#grouped), rendered in the order given. The default filter is a plain "contains" match with no ranking, so any ranking is our code. `limit` counts across all groups, so cap each group ourselves.

**Screen reader and focus.**

- Real focus stays in the input. The highlighted row is named through [`aria-activedescendant`](https://github.com/mui/base-ui/blob/v1.10.0/packages/react/src/utils/popups/interactions/useListNavigation.ts). Groups are [named by their label](https://github.com/mui/base-ui/blob/v1.10.0/packages/react/src/combobox/group/ComboboxGroup.tsx).
- [`Status`](https://github.com/mui/base-ui/blob/v1.10.0/packages/react/src/combobox/status/ComboboxStatus.tsx) and [`Empty`](https://github.com/mui/base-ui/blob/v1.10.0/packages/react/src/combobox/empty/ComboboxEmpty.tsx) are polite live regions. Keep both mounted and change only their contents.
- The Dialog [focuses its first tabbable element and returns focus on closing](https://base-ui.com/react/components/dialog#popup). When opened by touch it focuses the popup instead, so no on-screen keyboard appears. Use `initialFocus` to change that.
- Name the input and the dialog. In the old demo, VoiceOver [read the first option and never the input](https://github.com/mui/base-ui/issues/4247). The [fix](https://github.com/mui/base-ui/pull/4949) added a name and a description.
- In Safari, the Dialog's hidden focus guards can appear as [unnamed buttons](https://github.com/mui/base-ui/issues/5237). This is open. It also applies to the dialogs we already ship.
- Show the highlighted row with more than a faint background. The old demo [was reported for this](https://github.com/mui/base-ui/issues/4182).

**Nested steps.** Swap the groups when an action opens a second step. If the search text is empty before and after, the highlight [stays at its old position](https://github.com/mui/base-ui/issues/5146), so Enter could run the wrong record. A call to move the highlight was added, then [removed in October 2026](https://github.com/mui/base-ui/pull/5910). Maintainers say they are discussing proper support for nested palettes.

Two ways around it, neither tested:

1. Give `Autocomplete.Root` a `key` per step and focus the new input. The reporter found that a `key` resets the highlight but loses focus. A new input can also carry a new name, such as "Choose an organization".
2. Pass an empty list while the step's records load. With `autoHighlight="always"`, the [source](https://github.com/mui/base-ui/blob/v1.10.0/packages/react/src/combobox/root/AriaCombobox.tsx#L1205-L1237) clears the highlight on an empty list, then picks the first row when items arrive.

Going back is our code: Backspace in an empty input, and Escape by [cancelling the dialog's close](https://base-ui.com/react/handbook/customization).

**Keyboard.** In 1.10.0, Space in an empty input [runs the highlighted item](https://github.com/mui/base-ui/pull/5997). With the first item always highlighted, pressing Space straight after opening runs it. Prefer pages over actions in the first position, or don't highlight until the user types. Ctrl or Cmd+Enter on a highlighted link [does nothing yet](https://github.com/mui/base-ui/issues/6278).

**Dependencies and upkeep.** No new package. [Releases](https://github.com/mui/base-ui/releases) are roughly monthly, 11 so far in 2026, and the repository was pushed to on the day of this check. It is a busy project, with 576 open issues and pull requests.

## Bundle size

Measured by bundling with esbuild 0.28.2, minified, with React left out, then `gzip -9`. The first row holds every Base UI part `@def9/ui` imports today.

| Bundle | Minified | Gzipped | Added |
|---|---|---|---|
| `@def9/ui`'s Base UI parts, which already include Dialog | 299.8 kB | 100.7 kB | |
| With Autocomplete | 339.9 kB | 114.1 kB | 13.4 kB |
| With Combobox | 343.8 kB | 115.0 kB | 14.4 kB |
| With `cmdk` | 362.9 kB | 121.9 kB | 21.2 kB |

On their own, without the parts we already use, Dialog with Autocomplete is 57.0 kB gzipped and Dialog with `cmdk` is 46.0 kB. Autocomplete is only smaller here because the admin already loads code it shares.

These figures cover the libraries only. They leave out our own components and are not a build of the admin.

## Content security policy

The admin is served with [`script-src 'self'` and `style-src 'self'`](https://github.com/bosquejun/def9/blob/main/packages/frameworks/fastify/src/admin.ts#L24-L35), with no nonce. That blocks `<style>` elements and inline scripts.

- **Style props are fine.** Base UI's docs say the policy covers style attributes in server HTML and [doesn't affect JavaScript that sets styles](https://base-ui.com/react/utils/csp-provider#inline-style-attributes). The admin renders in the browser.
- **Base UI:** only `ScrollArea`, `Select` with `alignItemWithTrigger`, and `PasswordField` [add a `<style>`](https://base-ui.com/react/utils/csp-provider#disable-inline-style-elements). Our bundle of Dialog and Autocomplete creates none. The restored demo uses `ScrollArea`, so use a plain scrolling element, or wrap the admin in `<CSPProvider disableStyleElements>`.
- **`cmdk`:** its list adds none. `Command.Dialog` uses Radix Dialog, which [uses `react-remove-scroll`](https://github.com/radix-ui/primitives/blob/main/packages/react/dialog/src/dialog.tsx). That [adds a `<style>` element](https://github.com/theKashey/react-style-singleton/blob/master/src/singleton.ts), which our policy would block. Don't use that part.

## Recommendation

1. Raise `@base-ui/react` in `@def9/ui` to `^1.10.0`.
2. Add a general `dialog.tsx` from shadcn's `base-mira`, adjusted to DESIGN.md.
3. Write `command.tsx` on Autocomplete, using shadcn's names (`CommandDialog`, `CommandInput`, `CommandList`, `CommandGroup`, `CommandItem`, `CommandEmpty`) and a new `CommandStatus`. Take groups as data instead of children, because highlight handling on refresh depends on it.
4. Keep Base UI types out of the exported props where practical, so the parts can change later.
5. Prototype nested steps before fixing the interface. If neither workaround holds up, `cmdk`'s list inside our own Dialog is the fallback.

DESIGN.md asks for a functional reason before replacing a shadcn component. The reasons are Radix beside Base UI, the open screen reader and late-result bugs, and the lack of releases.

## Not verified

- **Nothing was run in a browser.** Behavior comes from docs, source and issue reports. The policy findings come from reading source and bundles.
- **No screen reader was used.** Test VoiceOver with Safari and NVDA before release.
- **Neither nested-step workaround was tried,** including whether the Dialog's focus handling interferes when the input is replaced.
- **iPhone scrolling.** A list inside a Dialog [couldn't be scrolled by touch](https://github.com/mui/base-ui/issues/6102) on 1.9.0. The reporter closed the issue without a linked fix, and we found none in the 1.10.0 changelog.
- **Other uses of 1.10.0.** We didn't check what else in the admin the upgrade affects.
- **shadcn's direction.** Whether the Autocomplete pull request will be merged is unknown.
