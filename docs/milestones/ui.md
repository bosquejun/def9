# Admin UI delivery

This work runs alongside [v0.1](v0.1.md). Independent validation of the install guide remains a separate release check. Record evidence before checking off a phase.

- [ ] **UI documentation.** Reach the gallery from desktop and mobile menus, sidebar, search and Markdown. Exercise each public component family with copyable code, keyboard controls, theme and viewport previews. Check accessibility, variants, imports and props.
- [ ] **Admin kit.** Run the Tasks tutorial in a clean app. Verify an override, validation, permission checks, saved changes, cache refresh, an unsaved edit and a widget.
- [ ] **Registry.** Install ten blocks (header, statistics, resource table, filters, resource form, empty state, details, confirmation, permissions and settings) and three interactive templates (resources, users and settings). Compare preview source and installed source. Test keyboard, mobile, themes and clean builds.
- [ ] **Installation.** Verify both installers, aliases, dependency conflicts, pinning, local edits, diff and opt-in updates against two releases.
- [ ] **Generation.** Exercise deterministic offline generation, extension, per-page ejection and contract drift checks in CI. Ensure untouched routes remain automatic.
- [ ] **Branding.** Verify sign-in, sidebar and favicon overrides. Exercise alternate shells with permissions, tenant switches and keyboard navigation.
- [ ] **Advanced customization.** Round-trip a theme through the builder and exported CSS. Verify optional organization branding resets when switching tenants.

## Verification on 22 December 2026

- The webpack static export and all 41 docs tests passed, including menu coverage, search, Markdown, the 12 paired examples and 13 registry entries. The default Turbopack build stalled.
- The CLI and registry type-checked. Seven CLI tests passed, including collision protection, aliases and dependency conflicts. The three copied templates compiled in a temporary NodeNext project using local dependencies.
- The packed Tasks tutorial generated a list page, registered it without overriding create or detail, checked the snapshot and built the app. A real contract change still needs an end-to-end diagnostic check.
- The admin passed 19 existing tests and two branding and shell tests. Two access tests could not bind a local port. Browser, keyboard and accessibility verification remains open.
- Follow up on per-tenant branding, custom field widgets, advanced field inference, additional shell layouts and testing upgrades across published releases.
