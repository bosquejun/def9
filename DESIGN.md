# Def9 — Design System

> Graphite Blueprint · Dark-first · Precision-engineered

**Brand:** def9.  
**Tagline:** Def9 once. Ship everywhere.  
**Positioning:** Contract-first building blocks for indie developers.  
**Design direction:** Graphite Blueprint

## 1. Purpose

This document is the source of truth for the visual design of Def9 across its application, admin workspace, documentation and landing page. Use it when creating or modifying interfaces. Existing functional requirements take precedence over illustrative sample content in this document.

## 2. Design philosophy

Def9 should feel like a precision-engineered, native developer workspace, not a generic SaaS dashboard. Combine Linear-inspired application architecture with the visual language of architectural blueprints.

- Dark mode is the default, including first visit. Allow an explicit light or system preference and persist the user's choice.
- Black and white are the primary brand colors. Graphite surfaces provide tonal depth; blueprint blue is the single brand accent.
- Use subtle gradients to suggest ambient light on solid material, not decorative color transitions.
- Prioritize workflows, readable information density, keyboard navigation and predictable interactions.
- Prefer shadcn/ui primitives, Tailwind CSS, Hugeicons (`@hugeicons/core-free-icons`), Geist Sans and Geist Mono, with League Spartan for large display headings.
- Use Bun for internal tooling where applicable; visual design must not depend on a runtime.
- Avoid ornamental UI, unnecessary cards and invented product features.

## 3. Brand identity

Use the approved Draft 9 icon: a quartered circular numeral-nine construction, sharp geometry, outlined diagonal tail and moderately visible drafting guides. Preserve the approved artwork rather than reconstructing it from memory.

The wordmark is lowercase `def9.` with a Geist-inspired bold geometric treatment, tight optical kerning and a square period. Use approved artwork for the wordmark; ordinary Geist text is a fallback, not a replacement for finalized custom lettering.

Use white artwork on dark surfaces and black artwork on light surfaces. Keep the mark monochromatic. Use `LogoWordmark` on admin sign-in and first-admin setup, `Logo` with drafting guides on other account screens and `LogoMark` in navigation. Navigation, favicons, and web app manifests crop the transparent margins around the artwork in `packages/ui/assets/source/logo-transparent.svg`. The favicon uses a square crop fitted to the artwork’s height. Run `node packages/ui/scripts/embed-logo.mjs` after changing the source to regenerate the embedded logos and sample web icon. Preserve the artwork's aspect ratio and keep its guides within the crop.

## 4. Color palette

| Token | Dark value | Purpose |
|---|---|---|
| Shell | `#0C0D0F` | Outer application background |
| Sidebar | `#111216` | Integrated navigation |
| Background | `#15171B` | Main content base |
| Inset | `#181A1F` | Workspace surface |
| Card | `#1C1E23` | Elevated content |
| Elevated | `#202228` | Secondary surfaces |
| Interactive | `#292C33` | Neutral hover |
| Border | `#2C2F36` | Subtle separation |
| Input | `#343740` | Control outline |
| Muted text | `#9498A1` | Secondary information |
| Foreground | `#F4F4F5` | Primary text |
| White | `#FFFFFF` | Brand artwork |
| Blueprint | `#3B82F6` | Focus, charts, selection |
| Blueprint hover | `#60A5FA` | Links and highlighted text |
| Blueprint pressed | `#2563EB` | Strong accent actions |
| Blueprint muted | `#1C2B40` | Selected navigation |
| Success | `#4ADE80` | Successful operation |
| Warning | `#FBBF24` | Warning |
| Error | `#F87171` | Failure |

Use neutral white primary buttons by default. Blue is reserved for meaningful interaction, focus, selected tabs, links, progress and technical illustrations. Green, amber and red are semantic status colors only. Do not use color alone to communicate status.

## 5. Surface architecture

Create depth through material-like shading, fine borders and controlled luminance differences. The sidebar blends into the outer shell. The main workspace is a single visibly rounded inset surface, brighter than the shell. Contextual panels may be separated by a divider rather than nested cards.

| Layer | Gradient or treatment |
|---|---|
| Shell | 145deg, `#141519` to `#0C0D0F` |
| Workspace | 145deg, `#1C1E23` to `#15171B` |
| Elevated | 180deg, `#25272E` to `#1C1E23` |
| Hover | Neutral, slightly brighter surface |
| Selected | Muted blue tint |
| Dialog/popover | Solid elevated surface, soft shadow |
| Tooltip | One step above popovers and hover (`#2E3139` dark), a firmer border and a small shadow; never the inverted foreground |

Sidebar navigation is the exception: its items have no background at all. They rest in the muted sidebar foreground, turn to the foreground on hover, and the current item has a foreground label with a blueprint icon (`text-blueprint-hover`).

Gradients should be nearly imperceptible. Do not apply gradients to every control, row or card. Avoid glassmorphism, glowing outlines, strong radial gradients and heavy shadows. Keep text contrast consistent across gradient endpoints.

## 6. Design tokens

Use the following as a proposed `globals.css` foundation for Tailwind CSS v4 and current shadcn/ui conventions. Merge with the existing project stylesheet rather than replacing unrelated imports, animation utilities or component tokens. For Tailwind v3, map these full-color values through the existing configuration instead of using `@theme`.

```css
:root {
  color-scheme: light;
  --radius: 0.5rem;
  --background: #fafafa;
  --foreground: #18181b;
  --card: #ffffff;
  --card-foreground: #18181b;
  --popover: #ffffff;
  --popover-foreground: #18181b;
  --primary: #18181b;
  --primary-foreground: #fafafa;
  --secondary: #f0f0f2;
  --secondary-foreground: #27272a;
  --muted: #f0f0f2;
  --muted-foreground: #62646c;
  --accent: #ededf0;
  --accent-foreground: #18181b;
  --destructive: #b91c1c;
  --destructive-foreground: #ffffff;
  --border: #dedfe3;
  --input: #c9cbd1;
  --ring: #2563eb;
  --sidebar: #f0f1f3;
  --sidebar-foreground: #52525b;
  --sidebar-primary: #18181b;
  --sidebar-primary-foreground: #ffffff;
  --sidebar-accent: #e1eafa;
  --sidebar-accent-foreground: #1e40af;
  --sidebar-border: #dedfe3;
  --sidebar-ring: #2563eb;
  --blueprint: #2563eb;
  --blueprint-hover: #1d4ed8;
  --blueprint-pressed: #1e40af;
  --blueprint-muted: #e1eafa;
  --blueprint-solid: #2563eb;
  --blueprint-foreground: #ffffff;
  --surface-shell: #f0f1f3;
  --surface-inset: #fafafa;
  --surface-elevated: #ffffff;
  --surface-interactive: #ededf0;
  --tooltip: #ffffff;
  --tooltip-foreground: #18181b;
  --tooltip-border: #d4d5da;
  --success: #166534;
  --warning: #92400e;
  --error: #b91c1c;
  --chart-1: #2563eb;
  --chart-2: #64748b;
  --chart-3: #15803d;
  --chart-4: #a16207;
  --chart-5: #71717a;
  --gradient-shell: linear-gradient(145deg, #f5f5f6, #e9eaed);
  --gradient-inset: linear-gradient(145deg, #ffffff, #fafafa);
  --gradient-elevated: linear-gradient(180deg, #ffffff, #f7f7f8);
  --shadow-inset: 0 1px 2px rgb(0 0 0 / 5%);
  --shadow-popover: 0 8px 24px rgb(0 0 0 / 10%);
}

.dark {
  color-scheme: dark;
  --background: #15171b;
  --foreground: #f4f4f5;
  --card: #1c1e23;
  --card-foreground: #f4f4f5;
  --popover: #22242a;
  --popover-foreground: #f4f4f5;
  --primary: #f4f4f5;
  --primary-foreground: #111216;
  --secondary: #24262c;
  --secondary-foreground: #e4e4e7;
  --muted: #202228;
  --muted-foreground: #9498a1;
  --accent: #292c33;
  --accent-foreground: #f4f4f5;
  --destructive: #ef4444;
  --destructive-foreground: #111216;
  --border: #2c2f36;
  --input: #343740;
  --ring: #3b82f6;
  --sidebar: #111216;
  --sidebar-foreground: #a1a1aa;
  --sidebar-primary: #f4f4f5;
  --sidebar-primary-foreground: #111216;
  --sidebar-accent: #1c2b40;
  --sidebar-accent-foreground: #dbeafe;
  --sidebar-border: #26282e;
  --sidebar-ring: #3b82f6;
  --blueprint: #3b82f6;
  --blueprint-hover: #60a5fa;
  --blueprint-pressed: #2563eb;
  --blueprint-muted: #1c2b40;
  --blueprint-solid: #2563eb;
  --blueprint-foreground: #ffffff;
  --surface-shell: #0c0d0f;
  --surface-inset: #181a1f;
  --surface-elevated: #202228;
  --surface-interactive: #292c33;
  --tooltip: #2e3139;
  --tooltip-foreground: #f4f4f5;
  --tooltip-border: #3b3e47;
  --success: #4ade80;
  --warning: #fbbf24;
  --error: #f87171;
  --chart-1: #60a5fa;
  --chart-2: #94a3b8;
  --chart-3: #4ade80;
  --chart-4: #fbbf24;
  --chart-5: #71717a;
  --gradient-shell: linear-gradient(145deg, #141519, #0c0d0f);
  --gradient-inset: linear-gradient(145deg, #1c1e23, #15171b);
  --gradient-elevated: linear-gradient(180deg, #25272e, #1c1e23);
  --shadow-inset: 0 1px 2px rgb(0 0 0 / 20%), inset 0 1px 0 rgb(255 255 255 / 3%);
  --shadow-popover: 0 8px 24px rgb(0 0 0 / 25%);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);
  --color-blueprint: var(--blueprint);
  --color-blueprint-hover: var(--blueprint-hover);
  --color-blueprint-muted: var(--blueprint-muted);
  --color-surface-shell: var(--surface-shell);
  --color-surface-inset: var(--surface-inset);
  --color-surface-elevated: var(--surface-elevated);
  --color-surface-interactive: var(--surface-interactive);
  --color-tooltip: var(--tooltip);
  --color-tooltip-foreground: var(--tooltip-foreground);
  --color-tooltip-border: var(--tooltip-border);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-error: var(--error);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --radius-sm: calc(var(--radius) - 2px);
  --radius-md: var(--radius);
  --radius-lg: calc(var(--radius) + 2px);
  --radius-xl: calc(var(--radius) + 4px);
}

.app-shell { background: var(--gradient-shell); }
.workspace-inset { background: var(--gradient-inset); box-shadow: var(--shadow-inset); }
```

Keep generic `accent` neutral; use `blueprint` explicitly for brand-specific interaction. Initialize the theme provider with dark as its default, not merely a dark CSS declaration. Load Geist fonts using the application's existing font pipeline.

## 7. Application shell

The rounded inset is a defining feature, not optional decoration. It holds the page: its content, tabs and contextual inspector sit inside one continuous rounded boundary. The top bar sits above it on the shell, like the sidebar: breadcrumbs on the left, lined up with the page's own left edge, and the theme menu on the right. Below a nav item's own page, such as a record or a create page, the breadcrumbs end with the page's title, which truncates on one line, and the page shows a back link above its title: a muted left arrow and the name of the page it belongs to, turning to the foreground on hover. The sidebar toggle belongs to the sidebar, at the right of the logo. Collapsed, the sidebar shows only the mark, which turns into the open button when pointed at or focused. On a phone, where the sidebar is hidden, the top bar starts with a menu button instead. Settings has a sidebar of its own, in the same place. Back takes the logo's place at the top, with no label over the whole list below it; collapsed, Back becomes the first icon under the open button. Settings slides in from the right, and the app slides back in from the left. The main sidebar opens it from the footer, just above the account. The bar starts at the top edge of the window, and the sidebar keeps 8px above its logo. Nav items can sit in groups, each under a small muted label in sentence case, with ungrouped items first and unlabelled; collapsed, the labels fold away and only the gap between groups remains.

```text
┌───────────────────────────────────────────────────────────┐
│ def9.     ▯     Home › Page                         ◐   │
│ Workspace     ╭─────────────────────────────┬───────────╮ │
│ Search        │ Page title / tabs           │           │ │
│               │                             │           │ │
│ Projects      │ Main content                │ Optional  │ │
│ Contracts     │                             │ inspector │ │
│ Registry      │                             │           │ │
│               │                             │           │ │
│ Settings      │                             │           │ │
│ Account       ╰─────────────────────────────┴───────────╯ │
└───────────────────────────────────────────────────────────┘
```

| Property | Default |
|---|---|
| Sidebar width | 224px |
| Collapsed sidebar | 48px |
| Top bar | 44px, on the shell from its top edge; breadcrumbs start 24px in, level with the page; the sidebar keeps its 8px top padding |
| Top bar widgets | Modules add small ghost icon buttons after the breadcrumbs or before the theme button, 4px apart |
| Inset margin | Directly below the top bar; 8px right and bottom |
| Workspace radius | 12px |
| Workspace border | 1px |
| Content padding | 24px (`p-space-xlarge`) |
| Inspector width | 320–360px; a two-column page's aside is 320px and moves below the main column under 48rem |
| Narrow page | 48rem, centered in the workspace, for forms, settings and reading |
| Vertical tabs | 192px list with a 1px track on its right and a blue indicator on the open tab; across the top under 640px |
| Unsaved changes bar | A pill in the solid accent (`bg-blueprint-solid`, white text), 24px above the bottom of the workspace inset, centered on it and staying put while the page scrolls, while a form has unsaved choices: the count, a ghost Discard and a white Save. It rises in with a short fade and scale |
| Confirm dialog | Every delete or remove, and signing out a session: the trigger uses the destructive button, and `ConfirmDialog` from `@def9/admin-kit` asks "Remove <thing>?", says what is lost, and runs the action from its own destructive button beside Cancel |
| Navigation row | 32px |
| Table row | 36–40px |

Use native shadcn SidebarProvider, Sidebar with inset variant, SidebarInset, SidebarTrigger and optionally ResizablePanelGroup. The inset should occupy the available viewport height. Avoid nested page-level scrolling; let content and inspector scroll independently when necessary.

```tsx
<SidebarProvider className="app-shell h-svh min-h-0 overflow-hidden" style={{ '--sidebar-width': '14rem', '--sidebar-width-icon': '3rem' } as React.CSSProperties}>
  <AppSidebar variant="inset" collapsible="icon" />
  <SidebarInset className="min-h-0 min-w-0 bg-transparent md:peer-data-[variant=inset]:rounded-none md:peer-data-[variant=inset]:mt-0 md:peer-data-[variant=inset]:shadow-none">
    <TopBar />
    <div className="workspace-inset flex min-h-0 flex-1 overflow-hidden border-t md:rounded-xl md:border">
      <main className="min-w-0 flex-1 overflow-auto">
        {children}
      </main>
      {/* Render only when relevant to the current workflow. */}
      <ContextualInspector />
    </div>
  </SidebarInset>
</SidebarProvider>
```

Adapt the example to the installed shadcn version. SidebarInset may already provide margins and shadow; do not duplicate them. Keep the sidebar visually integrated with the shell and preserve the rounded boundary in expanded and collapsed states. On mobile, use the native sheet sidebar and a full-width workspace; move the inspector to a sheet or dedicated view.

## 8. Typography

Geist Sans is the primary interface font. Geist Mono is used for code, identifiers, versions, terminal output and technical annotations. Use tabular numerals for comparable numeric values.

League Spartan, bold, is the display font, written `font-display`. Its round, geometric letters echo the wordmark. Use it only for headings of about 32px and larger on the landing page, documentation page titles and onboarding, with slightly tight tracking. Application screens, including page titles, stay in Geist, and the wordmark stays approved artwork rather than set text.

| Element | Size | Weight |
|---|---|---|
| Page title | 24px | 600 |
| Section heading | 16px | 600 |
| Component heading | 14px | 500–600 |
| Body | 13–14px | 400 |
| Navigation | 13px | 500 |
| Table | 13px | 400 |
| Metadata | 12px | 400 |
| Technical annotation | 11–12px | 500 |
| Code | 12–13px | 400 |

Use natural line heights around 1.4–1.6 for prose. Headings may use slightly tighter tracking. Avoid oversized welcome headings, all-caps body text and excessive tiny labels. Landing-page headings may be larger than application headings.

## 9. Spacing and geometry

Use compact spacing on a 4px grid, always through these tokens:

| Token | Size | Use |
|---|---|---|
| `space-xsmall` | 4px | Label to input, title to description |
| `space-small` | 8px | Items in a row, list rows |
| `space-medium` | 12px | Form fields, parts of one section |
| `space-large` | 16px | Page title to content |
| `space-xlarge` | 24px | Page padding, between sections |
| `space-xxlarge` | 32px | Around a standalone screen, such as sign-in |

Write them as classes, such as `gap-space-small`, `px-space-large` or `-mx-space-small`. Avoid numbers such as `p-4`. Pick the step by its use, and don't change it at breakpoints without a reason. shadcn's components keep their own inner padding. Compact controls use 8–12px internal padding. Align text baselines and icon centers. Prefer 6px control radii, 8px panel radii and 12px workspace/dialog radii. Pills are reserved for compact semantic tags, not general buttons.

## 10. Component standards

| Component | Guidance |
|---|---|
| Button | 32px tall, like every control, and 44px on a touch screen; `lg` (36px) only for a lone action, 6px radius; white primary, neutral secondary, ghost tertiary |
| Input / Select | 32px tall, 44px on a touch screen, clear label, visible focus and error state |
| Checkbox / Radio / Switch | Neutral outline when off. Checked, mixed, and on states use `blueprint-solid` with a `blueprint-foreground` checkmark, dash, dot, or thumb. |
| Sidebar | Native grouped navigation, compact rows, muted icons, restrained selected state |
| Card | Use only for genuinely distinct content; subtle border and 8px radius |
| Table | Horizontal dividers, compact rows, aligned numeric columns, accessible sorting |
| Tabs | Page tabs: underline with a blue indicator. Segmented tabs (a view switch): the same box as a text field (1px `border`, 6px radius, field fill), with the open segment filled in the solid accent with white text; 32px tall like a field, with an icon button beside them as an outline button of the same size |
| Dialog | 12px radius, solid elevated background, accessible focus management |
| Dropdown / Popover | 8px radius, soft shadow, compact keyboard-friendly rows |
| Tooltip | Brief contextual help; never the sole source of essential information |
| Badge | Small, muted, meaningful semantic label |
| Progress | Thin tracks, clear labels and accessible values |
| Icons | Hugeicons free set through `Icon` from `@def9/ui/components/icon`, generally 16px, stroke 2 |
| Command | Command palette with visible keyboard shortcut and searchable actions |
| Skeleton | Match the real content geometry; no dramatic shimmer |
| Toast | Brief feedback, action when useful; errors remain discoverable in context |
| Separator | Prefer over unnecessary enclosing cards |

Use native component accessibility behavior. Do not replace shadcn primitives with bespoke controls without a functional reason. Prefer semantic variants and shared tokens over per-screen hard-coded styling.

## 11. Workflow-first screens

### Overview

An overview should surface actionable work, recent changes and meaningful progress. Do not add metric cards simply to fill space. Use compact titles, inline metadata, tables and grouped sections.

### Project detail

A project detail view may use breadcrumbs, a compact title, local tabs, property rows, updates, a primary list and an optional right inspector. The inspector belongs inside the main inset and can be hidden when irrelevant.

### Lists and tables

Support filtering, sorting, searching, selection and contextual row actions where required. Keep important actions discoverable. Provide meaningful empty, loading, error and no-results states. Use real data; do not invent coverage, build statistics or functionality.

### Create, edit and remove

Creating a record is a page of its own at `/new` under its list, never a modal: a narrow page with a back link to the list, titled "New <thing>", one sentence on what happens next, the fields, then the primary "Create <thing>" button with a ghost Cancel link back to the list. The list's primary header button opens it, and creating opens the new record. Editing happens on the record's page: a few fields save with their own button, many choices wait in the unsaved changes bar. Removing sits last on the record's page, or its General tab, with a sentence on what is lost. Every delete or remove, of a record or of a row such as a role's member, and signing out a session, uses the destructive button and confirms in `ConfirmDialog`. Besides confirming, a dialog is only for creating something without leaving another task, such as a new tag from a picker, with one to three fields.

Records people configure (roles) put their work in tabs across the top, with name, facts and removal last under General. Records people mostly read (requests) keep their facts in the aside. Settings lists use the narrow page, so a short table's columns stay close.

### Admin sign-in and first-admin setup

At 1024px and wider, divide the full viewport with a 1px vertical rule. The left 55% holds the module illustration over a fading grid. The right 45% centers a form up to 360px wide with a left-aligned 112px wordmark and 44px controls. Keep the theme menu in the upper-right corner. Below 1024px, show the form and theme menu alone.

Keep the 18-second Assembly, Relay and Orbit loop mounted through theme and form changes. Reduced motion shows the static diagram and skips the 200ms form entrance.

### Technical content

Use Geist Mono for filenames, commands and code. Provide copy actions for snippets where useful. Syntax highlighting should be restrained, readable and theme-aware. Preserve horizontal scrolling for long code lines.

Navigation labels such as Projects, Contracts, Builds, Registry and Releases are illustrative; actual routes and capabilities must follow the product specification.

## 12. Blueprint visual language

Def9 is an app you assemble, so its drawings show assembly: blocks on a sheet, seen from above at a 2:1 angle. Every line means something. Keep them quiet enough that people notice the work first and the drawing second.

### What the lines mean

| Drawn as | Means |
|---|---|
| Solid graphite block | A module that's installed |
| Dashed outline | Something that isn't there yet: a module to add, an empty list, a missing page |
| Blue block | The one block the drawing is about. One per drawing, never two |
| Leader with a dot | A label for the block the dot sits on |
| Dashed puzzle piece | Room for a module of the reader's own. Its outline is blue in the hero, which invites them to build one |
| Dashed line across the sheet | A construction line, on the edges of the footprints it lines up |
| Faint square grid | The sheet itself |

Use the same meaning everywhere. A dashed outline is never decoration.

### Parts

| Part | Where | Use |
|---|---|---|
| `Block`, `Footprint` | `@def9/ui/components/block` | An installed module and an empty place for one, inside an `<svg>` |
| `BlockDrawing` | `@def9/ui/components/block` | One block or footprint by itself |
| `EmptyState` | `@def9/ui/components/empty-state` | A page with nothing to list yet: a footprint beside one sentence on how the first item arrives |
| `blueprint-sheet` | `globals.css` | The drafting grid behind a page's opening or a screen that stands alone |
| `blueprint-sheet-clear` | `globals.css` | The same grid, clear in the middle where a form sits |

- A block's top is 152 by 76 units and its side is 24. Lines stay 1px at every size, so a small block and a large one look like the same drawing.
- A block carries its module's admin icon, laid flat on its top.
- The grid is 24px, 1px lines at 8% opacity in `sidebar-foreground`. It always fades. Set where with `--sheet-fade`.
- Labels on a drawing are real text or real buttons, never text inside the image. Hide the drawing itself from screen readers.
- Write only what's true. Counts and routes on a drawing come from the contracts.

### How much, on which page

| Page | Blueprint |
|---|---|
| Landing page | The full drawing: blocks, construction lines, grid |
| Documentation | The grid behind the title. A module's page also shows its block |
| Admin sign-in and first-admin setup | The module illustration and its grid in the left panel, as in section 11 |
| Other account, access and error screens | The grid, clear around the form or message |
| Empty lists | One footprint beside the sentence |
| Loading | The Def9 loader, which draws its own guides |
| Tables, forms, records, settings, long text | None |

Do not tile blueprint patterns across operational tables, forms or every application surface. Do not use the logo as a repetitive decorative building block. Avoid the props of a blueprint, such as title blocks, drawing numbers, revision stamps, compass roses, paper texture and handwriting. They dress a page up without saying anything about it.

## 13. Documentation and landing page

Use Fumadocs' native navigation, search, sidebar, table of contents, code blocks and MDX components. Share the application typography, palette and brand assets while preserving documentation-specific readability. Use a comfortable reading width around 65–80 characters.

The landing page demonstrates the product instead of describing it:

1. **Hero.** The tagline runs across the top. Below it, the visitor installs modules onto the drawing, and `def9.config.ts` beside it changes the way `def9 add` would change it. Auth is there from the start, because `def9 create` installs it. The fourth place is a dashed puzzle piece for the visitor's own module, linked to the tutorial. With every available module in, the blocks, their footprints and the construction lines close into one app. Each block slides in from its own side, along the construction lines, and leaves the same way. That plays once by itself when the drawing comes into view, ends with the puzzle piece sliding in beside the closed app and one blue line drawn around all four, and rests there. A label appears only after its own block lands, and moves with it. After that the visitor takes modules out and puts them back, or starts over. It never loops.
2. **One module, taken apart.** The contract, the layers Def9 makes from it and the code you write, in the order a request goes through them. Pointing at a layer lights its edges and marks the lines of the contract it comes from. The code is graphite and white like the config above it, so the marked lines are the only blue.
3. **The modules that exist,** as a list with their counts, then a dashed puzzle piece for the reader's own.
4. **The start.** The assembled app with room beside it, and the way to the install guide.

Use generous whitespace and a strict layout grid. Avoid generic feature-card walls, inflated claims, decorative metrics and duplicate calls to action. Only show installation commands or APIs that actually exist. Only modules people can install get a solid block, a count or an Add button on the site. Planned ones belong on the roadmap page. Feedback is the sample app's module, not one Def9 ships, so the site doesn't present it.

## 14. Motion

| Interaction | Duration |
|---|---|
| Hover | 100ms |
| Press | 80ms |
| Dropdown | 150ms |
| Dialog | 180ms |
| Inspector | 200ms |
| Sidebar collapse | 200ms |
| A block dropping onto its footprint | 620ms, `cubic-bezier(0.16, 1, 0.3, 1)`, and 260ms to lift off again. Landing page only |
| Switching to or from the settings sidebar | 200ms, 12px slide with a fade, `cubic-bezier(0.16, 1, 0.3, 1)` |

Use restrained opacity, color and transform transitions with ease-out for entrances. Avoid bouncing, floating decoration, animated gradients and unnecessary layout motion. Respect prefers-reduced-motion and remove nonessential animation when requested.

Use the Def9 loader in `packages/ui/assets/source/def9-loader.svg` for startup and lazy loading. The startup splash shows a single centered animation until the sign-in screen or workspace is ready. Lazy pages and panels use `Loader` from `@def9/ui/components/loader` in their existing layout. Show the static artwork when reduced motion is enabled.

## 15. Accessibility and responsive behavior

Target WCAG 2.2 AA. Verify text contrast of at least 4.5:1 for normal text and 3:1 for large text; ensure meaningful non-text controls and focus indicators have sufficient contrast. The subtle decorative border token is not automatically sufficient for identifying interactive controls: strengthen control boundaries where needed. Every control (text fields, selects, checkboxes, radios, switches, outline buttons, tabs) draws the same 1px `border` as the workspace inset, so the page has one line weight; controls stay identifiable through their fill, label and a strong focus ring and checked state. Test actual rendered gradients, states and foreground/background combinations.

Use visible keyboard focus, semantic landmarks, proper labels, accessible names for icon-only controls, logical tab order and native keyboard interactions. Do not rely on color alone. Provide text or icons for status, chart summaries and accessible error messages. Maintain at least 24px target sizes or appropriate spacing under WCAG exceptions; prefer larger touch targets on mobile.

At narrow widths, collapse the sidebar, stack content and move the inspector into a sheet or separate route. Preserve functionality at 200% zoom and test reflow at 320 CSS pixels. Allow tables and code blocks to scroll where necessary. Avoid clipping content or creating inaccessible fixed-height regions.

## 16. Anti-AI-slop rules

- No oversized welcome banners in operational screens.
- No gradient-filled headings, neon glow, decorative purple/cyan gradients or excessive glassmorphism.
- No generic bento dashboards or cards around every section.
- No gratuitous badges, pills, icons, shadows or rounded containers.
- No decorative illustrations unrelated to the workflow.
- No split hero with copy on one side and a product shot on the other, and no headline centered over a terminal.
- No small label above a heading, and no numbered sections unless the order matters.
- No fake metrics, fake commands, fabricated data or unsupported product claims.
- No arbitrary colors, spacing, typography or corner radii.
- No excessive whitespace that reduces useful information density.
- No unnecessary replacement of existing shadcn components.
- No imitation of Linear's brand assets; borrow its layout principles, not its identity.
- Do not remove the rounded inset workspace from desktop application screens.

## 17. Implementation and review checklist

- [ ] Dark mode is the initial default; explicit theme preference persists.
- [ ] Approved Draft 9 artwork and wordmark are used correctly.
- [ ] Outer shell and inset workspace are visibly distinct.
- [ ] Entire workspace has one continuous rounded boundary on desktop.
- [ ] Sidebar and contextual inspector behave correctly at different widths.
- [ ] Gradients are subtle and neutral; blue is restrained.
- [ ] Components use shared shadcn primitives and semantic tokens.
- [ ] Typography, spacing and radii follow the system.
- [ ] Real product workflows and data drive the layout.
- [ ] Loading, empty, error, disabled, hover and focus states are handled.
- [ ] Keyboard navigation, contrast, reduced motion and responsive reflow are tested.
- [ ] Documentation and application share the same identity.
- [ ] Dashed means not there yet, solid means installed, and one block at most is solid blue.

## 18. Coding agent directive

All Def9 interfaces must follow Graphite Blueprint. Dark mode is the default. Use monochromatic graphite surfaces, white foreground typography and restrained blueprint-blue accents. Create depth through subtle tonal gradients, surface separation, fine borders and minimal shadows. Use a Linear-inspired inset workspace architecture with a clearly visible rounded content container. Prefer shadcn/ui primitives, Hugeicons, Geist Sans and Geist Mono. Prioritize functional layouts, compact controls, keyboard accessibility and consistent design tokens. Avoid generic SaaS templates and AI-generated visual conventions.

Before implementing a screen, inspect existing components and product requirements. Reuse established primitives and tokens. Do not introduce new visual conventions without a reason. When requirements conflict, preserve functionality and accessibility, and document the decision.

## 19. Specification status

The dark palette, dimensions and gradients are proposed implementation defaults derived from the approved visual direction. The light palette, chart colors and responsive details are supplemental proposals. Code snippets are integration examples, not a tested application. Validate them against the installed shadcn and Tailwind versions and test accessibility in the running product. Approved logo source assets are separate from this document.
