# UI for modules and websites

See the [UI guide](../../apps/docs/content/docs/ui/index.mdx) for installation and working examples.

## Delivery decisions

Track acceptance in [the UI roadmap](../milestones/ui.md). The following describes planned capabilities.

Keep shared primitives and semantic tokens in @def9/ui. Keep routing, permissions, typed queries and tenant state accessible independently of those primitives through @def9/admin-kit. Support standalone React applications progressively. The framework-independent client stays separate.

Use a private @def9/registry workspace in packages/registry. Publish static shadcn-compatible JSON through the docs site, versioned with Def9. Render examples from the distributed sources, with isolated environments for templates. Include machine-readable metadata and Markdown. Separate universal blocks from connected examples derived from auth, feedback and organizations.

Both shadcn add and def9 ui add should resolve the same entry. Default to library imports. Allow aliases and optional local primitive copies. Resolve packages, peers, registry items and styles before writing. Report conflicts and add only missing dependencies. Developers own copied files. Keep a version baseline for diff and require explicit update before replacing edits.

Keep presentation metadata in defineAdmin. Infer columns and fields from contracts, including enums, dates, arrays and nested groups. Permit typed widget overrides. Generate from pinned local templates. Eject list, create or detail individually through existing route overrides. Preserve typed validation, query invalidation, permissions and tenant scope. Report changed, removed and required fields with def9 ui check. Never regenerate on build.

Allow app-owned logos, favicon, CSS variables, density and shell overrides. Offer inset, classic, compact, top and custom layouts. Keep routing and session providers above the shell. The application controls sidebar, page action and detail placements alongside existing widget slots. Keep optional organization branding out of shared primitives.
