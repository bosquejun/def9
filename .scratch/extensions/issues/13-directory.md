# What the directory lists, and who gets in

Type: grilling
Status: resolved
Blocked by: 03, 09

## Question

What does the directory page on def9.dev show, and how does a package get onto it?

- By itself from npm, after a review, or by pull request. Who spends that time, and how does a harmful or abandoned package come off?
- What each entry shows: module or extension, what it extends, which Def9 versions it works with, its last release, its source, and whether it's official.
- How it stays up to date, since the site is static.
- Whether adapters and UI blocks belong on it too.
- When to open it. On 23 December 2026 npm had no Def9 packages from other authors, and an empty directory looks abandoned. The [discoverability map](../../discoverability/map.md) still asks whether one would bring people in.

## Answer

Settled and built on 25 and 26 December 2026. The directory is one page at `def9.dev/directory` with a page for each package, and lists modules, extensions and adapters.

- **Registration:** authors publish to npm with [what a package declares](09-package.md), and do nothing else.
- **Discovery:** [a weekly job](../../../.github/workflows/directory.yml) searches npm for `def9-module` and `def9-adapter`, not the wider `def9`, which anything about Def9 may use. It opens one pull request with the new packages, and someone merges it by hand. It can also be started by hand. While its last pull request is open it waits, so it can't undo corrections there.
- **What the job checks:** both keywords, a valid `def9` block, `@def9/core` in `peerDependencies`, a README, a license and a link to the code. An ID or a name that's taken is refused. When two new packages want one ID, the one that was on npm first gets it. A package that fails is left out and tried again the next week, and the pull request says why, so one can't hold up the rest. The job never installs or runs a package.
- **Files:** [`directory/`](../../../directory/README.md) at the root of the repository has one file per package. The path is the npm name, so a package can't be listed twice.
- **What strangers write:** their name, description and links are copied into the file, so a person sees them before they're on def9.dev. Reading those from npm at build time would let an author change them after the merge. The job later updates only what the package's code decides: its ID, what it extends and needs, and where the code is.
- **What comes from npm at build time:** the version, its date, the Def9 versions it works with, whether it's deprecated, and the downloads. [A daily job](../../../.github/workflows/refresh-site.yml) rebuilds the site. When npm doesn't answer, the build passes without them.
- **What a person checks:** that the package does what it says, isn't spam or harmful at a glance, and doesn't claim to be by Def9. Nobody reviews its code, and the page says so.
- **Stale packages:** labelled and listed last in their category, never removed for age. The labels are "Deprecated", "Doesn't support the current Def9" and "No release in a year".
- **Removal:** `hidden` in the file gives a reason: harmful, spam, impersonation or request. Packages that build on a hidden one leave with it, so hiding never waits for them. The job doesn't propose a hidden package again.
- **Who makes it:** every card says who, such as By Def9 or By Acme. There's no Official or Verified badge.
- **Finding one:** a search, and filters by type and category.
- **The old docs page:** `/docs/catalog` leads to the directory.

UI blocks aren't covered. They have [a registry of their own](../../../docs/def9/ui.md).
