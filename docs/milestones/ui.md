# Admin UI delivery

This work runs alongside [v0.1](v0.1.md). Independent validation of the install guide remains a separate release check. Record evidence before checking off a phase.

- [ ] **UI documentation.** Reach the gallery from desktop and mobile menus, sidebar, search and Markdown. Exercise each public component family with copyable code, keyboard controls, theme and viewport previews. Check accessibility, variants, imports and props.
- [x] **Admin kit.** Run the Tasks tutorial in a clean app. Verify an override, validation, permission checks, saved changes, cache refresh, an unsaved edit and a widget.
- [ ] **Registry.** Install ten blocks (header, statistics, resource table, filters, resource form, empty state, details, confirmation, permissions and settings) and three interactive templates (resources, users and settings). Compare preview source and installed source. Test keyboard, mobile, themes and clean builds.
- [ ] **Installation.** Verify both installers, aliases, dependency conflicts, pinning, local edits, diff and opt-in updates against two releases.
- [x] **Generation.** Exercise deterministic offline generation, extension, per-page ejection and contract drift checks in CI. Ensure untouched routes remain automatic.
- [x] **Branding.** Verify sign-in, sidebar and favicon overrides. Exercise alternate shells with permissions, tenant switches and keyboard navigation.
- [x] **Advanced customization.** Round-trip a theme through the builder and exported CSS. Verify optional organization branding resets when switching tenants.

## Verification on 26 December 2026

- **Advanced customization.** Each organization has its own name and logo, and its pages show them in place of the app's. `node scripts/check-keyboard.mjs` opens an invite, creates an account, joins, and signs in again at the organization's address. Each page has the organization's name and icon in the browser tab and its logo on the page, and nothing of the app's. Then it switches to an organization without a logo, which gets an icon of its own, and to the whole app, whose own tab and loader come back. The theme's round trip was checked on 23 December.

## Verification on 23 December 2026

- **Previews.** `node scripts/check-ui.mjs` opens all 15 previews in Chrome at 375 and 1280 pixels. Nothing is too wide, every control Tab reaches has a name and stays in view, and the resources template creates, renames, finds and deletes a record by keyboard. Each preview is now a page of its own in a frame. Before, its dialogs, menus and tooltips opened in the docs page behind it. The default Turbopack export builds.
- **Admin kit.** `node scripts/check-preview-packages.mjs` builds the Tasks tutorial from packed packages, then [uses its admin in Chrome](../../scripts/check-tasks-admin.mjs): the overridden detail page, validation messages, Discard and Save on an unsaved edit, the list and home widget after a save without a reload, and refusal of an account without access.
- **Generation.** The same check generates and ejects the list offline, edits the copy and finds the edit in the browser, while creation stays automatic. Changing the contract's title limit makes `def9 ui check` fail and name `create.title`. It runs in CI.
- **Branding.** The same check finds the logo, colors and favicon address on the sign-in page and in the admin. A second build uses its own layout with organizations: a skip link, module links, a line only a moderator sees, and closing and opening an organization, by keyboard. `ModuleLink` used to crash a custom layout.
- **Theme.** The CSS from the theme builder gives a button the colors that the builder previewed.
- **Upgrades.** A CLI test updates untouched files to a later version, refuses mismatched `@def9/ui` versions, keeps edited files and adds a block that the later template needs. The later version is a changed copy of this one.

Still open:

- **UI documentation and registry.** Measure text contrast, and try every preview in both themes. Work through the users and settings templates.
- **Installation.** Run `shadcn add` against the hosted registry, and update between two published releases. No published release has the registry yet.

## Verification on 22 December 2026

- The webpack static export and all 41 docs tests passed, including menu coverage, search, Markdown, the 12 paired examples and 13 registry entries. The default Turbopack build stalled.
- The CLI and registry type-checked. Seven CLI tests passed, including collision protection, aliases and dependency conflicts. The three copied templates compiled in a temporary NodeNext project using local dependencies.
- The packed Tasks tutorial generated a list page, registered it without overriding create or detail, checked the snapshot and built the app. A real contract change still needs an end-to-end diagnostic check.
- The admin passed 19 existing tests and two branding and shell tests. Two access tests could not bind a local port. Browser, keyboard and accessibility verification remains open.
- Follow up on per-tenant branding, custom field widgets, advanced field inference, additional shell layouts and testing upgrades across published releases.
