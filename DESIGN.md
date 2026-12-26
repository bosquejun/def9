---
name: Def9
description: Graphite Blueprint. Dark-first graphite surfaces, Blueprint Blue primary actions, and drawings of an app you assemble.
colors:
  # Dark is the default. Each -light entry is the same token in light mode.
  background: "#15171b"
  foreground: "#f4f4f5"
  card: "#1c1e23"
  card-foreground: "#f4f4f5"
  popover: "#22242a"
  popover-foreground: "#f4f4f5"
  primary: "#2563eb"
  primary-foreground: "#ffffff"
  primary-hover: "#1d4ed8"
  primary-pressed: "#1e40af"
  secondary: "#24262c"
  secondary-foreground: "#e4e4e7"
  muted: "#202228"
  muted-foreground: "#9498a1"
  accent: "#292c33"
  accent-foreground: "#f4f4f5"
  destructive: "#ef4444"
  destructive-foreground: "#111216"
  border: "#2c2f36"
  input: "#343740"
  input-outline: "#6c6f79"
  ring: "#3b82f6"
  sidebar: "#111216"
  sidebar-foreground: "#a1a1aa"
  sidebar-primary: "#2563eb"
  sidebar-primary-foreground: "#ffffff"
  sidebar-accent: "#1c2b40"
  sidebar-accent-foreground: "#dbeafe"
  sidebar-border: "#26282e"
  sidebar-ring: "#3b82f6"
  blueprint: "#3b82f6"
  blueprint-hover: "#60a5fa"
  blueprint-pressed: "#2563eb"
  blueprint-muted: "#1c2b40"
  blueprint-solid: "#2563eb"
  blueprint-foreground: "#ffffff"
  surface-shell: "#0c0d0f"
  surface-inset: "#181a1f"
  surface-elevated: "#202228"
  surface-interactive: "#292c33"
  tooltip: "#2e3139"
  tooltip-foreground: "#f4f4f5"
  tooltip-border: "#3b3e47"
  success: "#4ade80"
  warning: "#fbbf24"
  error: "#f87171"
  chart-1: "#60a5fa"
  chart-2: "#94a3b8"
  chart-3: "#4ade80"
  chart-4: "#fbbf24"
  chart-5: "#71717a"
  gradient-elevated-start: "#25272e"
  gradient-elevated-end: "#1c1e23"
  background-light: "#fafafa"
  foreground-light: "#18181b"
  card-light: "#ffffff"
  card-foreground-light: "#18181b"
  popover-light: "#ffffff"
  popover-foreground-light: "#18181b"
  primary-light: "#2563eb"
  primary-foreground-light: "#ffffff"
  primary-hover-light: "#1d4ed8"
  primary-pressed-light: "#1e40af"
  secondary-light: "#f0f0f2"
  secondary-foreground-light: "#27272a"
  muted-light: "#f0f0f2"
  muted-foreground-light: "#62646c"
  accent-light: "#ededf0"
  accent-foreground-light: "#18181b"
  destructive-light: "#b91c1c"
  destructive-foreground-light: "#ffffff"
  border-light: "#dedfe3"
  input-light: "#c9cbd1"
  input-outline-light: "#7f8189"
  ring-light: "#2563eb"
  sidebar-light: "#f0f1f3"
  sidebar-foreground-light: "#52525b"
  sidebar-primary-light: "#2563eb"
  sidebar-primary-foreground-light: "#ffffff"
  sidebar-accent-light: "#e1eafa"
  sidebar-accent-foreground-light: "#1e40af"
  sidebar-border-light: "#dedfe3"
  sidebar-ring-light: "#2563eb"
  blueprint-light: "#2563eb"
  blueprint-hover-light: "#1d4ed8"
  blueprint-pressed-light: "#1e40af"
  blueprint-muted-light: "#e1eafa"
  blueprint-solid-light: "#2563eb"
  blueprint-foreground-light: "#ffffff"
  surface-shell-light: "#f0f1f3"
  surface-inset-light: "#fafafa"
  surface-elevated-light: "#ffffff"
  surface-interactive-light: "#ededf0"
  tooltip-light: "#ffffff"
  tooltip-foreground-light: "#18181b"
  tooltip-border-light: "#d4d5da"
  success-light: "#166534"
  warning-light: "#92400e"
  error-light: "#b91c1c"
  chart-1-light: "#2563eb"
  chart-2-light: "#64748b"
  chart-3-light: "#15803d"
  chart-4-light: "#a16207"
  chart-5-light: "#71717a"
  gradient-elevated-start-light: "#ffffff"
  gradient-elevated-end-light: "#f7f7f8"
typography:
  display:
    fontFamily: "League Spartan Variable, Geist Variable, sans-serif"
    fontSize: "min(10vw, clamp(2.75rem, 7.4vw, 6rem))"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "League Spartan Variable, Geist Variable, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Geist Variable, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Geist Variable, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  control:
    fontFamily: "Geist Variable, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
  metadata:
    fontFamily: "Geist Variable, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
  code:
    fontFamily: "Geist Mono Variable, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  full: "9999px"
spacing:
  space-xsmall: "4px"
  space-small: "8px"
  space-medium: "12px"
  space-large: "20px"
  space-xlarge: "24px"
  space-xxlarge: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  button-inverse:
    backgroundColor: "{colors.primary-foreground}"
    textColor: "{colors.primary}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    typography: "{typography.control}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  button-ghost-hover:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    height: "32px"
  input:
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 10px"
  segmented-tab-active:
    backgroundColor: "{colors.blueprint-muted}"
    textColor: "{colors.blueprint-hover}"
    rounded: "3px"
  badge:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.full}"
    height: "20px"
    padding: "0 8px"
  tooltip:
    backgroundColor: "{colors.tooltip}"
    textColor: "{colors.tooltip-foreground}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
  confirm-dialog:
    backgroundColor: "{colors.popover}"
    textColor: "{colors.popover-foreground}"
    rounded: "{rounded.xl}"
    padding: "16px"
  unsaved-changes:
    backgroundColor: "{colors.blueprint-solid}"
    textColor: "{colors.blueprint-foreground}"
    rounded: "{rounded.full}"
---

# Def9 — Design System

> Graphite Blueprint · Dark-first · Precision-engineered

**Brand:** def9.  
**Tagline:** Def9 once. Ship everywhere.  
**Positioning:** A TypeScript framework for SaaS apps, with modules you install instead of a boilerplate you maintain.  
**Design direction:** Graphite Blueprint

## 1. Purpose

This document is the source of truth for the visual design of Def9 across its application, admin workspace, documentation and landing page. Use it when creating or modifying interfaces. Existing functional requirements take precedence over illustrative sample content in this document.

## 2. Design philosophy

Def9 should feel like a precision-engineered, native developer workspace, not a generic SaaS dashboard. Combine Linear-inspired application architecture with the visual language of architectural blueprints.

- Dark mode is the default, including first visit. Allow an explicit light or system preference and persist the user's choice.
- Blueprint Blue, black and white are the primary brand colors. Blue identifies the main action and current location. Graphite surfaces provide depth. The logo and wordmark are white on dark surfaces and blue on light ones.
- Use subtle gradients to suggest ambient light on solid material, not decorative color transitions.
- Prioritize workflows, readable information density, keyboard navigation and predictable interactions.
- Prefer shadcn/ui primitives, Tailwind CSS, Hugeicons (`@hugeicons/core-free-icons`), Geist Sans and Geist Mono, with League Spartan for large display headings.
- Use Bun for internal tooling where applicable; visual design must not depend on a runtime.
- Avoid ornamental UI, unnecessary cards and invented product features.

## 3. Brand identity

Use the approved Draft 9 icon: a quartered circular numeral-nine construction, sharp geometry, outlined diagonal tail and moderately visible drafting guides. Preserve the approved artwork rather than reconstructing it from memory.

The wordmark is lowercase `def9.` with a Geist-inspired bold geometric treatment, tight optical kerning and a square period. Use approved artwork for the wordmark; ordinary Geist text is a fallback, not a replacement for finalized custom lettering.

Use white artwork on dark surfaces and Primary blue (`#2563EB`) artwork on light surfaces, and white on a blue background, as in the app icons. The source artwork is blue, and dark mode turns it white with `brightness(0) invert(1)`. The favicon stays blue, since a browser tab may be dark or light. Use `LogoWordmark` on admin sign-in and first-admin setup, `Logo` with drafting guides on other account screens and `LogoMark` in navigation. Navigation, favicons, and web app manifests crop the transparent margins around the artwork in `packages/ui/assets/source/logo-transparent.svg`. The favicon uses a square crop fitted to the artwork’s height. Run `node packages/ui/scripts/embed-logo.mjs` after changing the source to regenerate the embedded logos, the sample web icon and the docs footer's animated logo. The docs site's link preview and PNG icons come from `node apps/docs/scripts/images.ts`, which draws them from the same blocks, colors and artwork. Preserve the artwork's aspect ratio and keep its guides within the crop.

## 4. Color palette

| Token             | Dark value | Purpose                                     |
| ----------------- | ---------- | ------------------------------------------- |
| Shell             | `#0C0D0F`  | Outer application background                |
| Sidebar           | `#111216`  | Integrated navigation                       |
| Background        | `#15171B`  | Main content base                           |
| Inset             | `#181A1F`  | Workspace surface                           |
| Card              | `#1C1E23`  | Elevated content                            |
| Elevated          | `#202228`  | Secondary surfaces                          |
| Interactive       | `#292C33`  | Neutral hover                               |
| Border            | `#2C2F36`  | Subtle separation                           |
| Input             | `#343740`  | Control fill, at 30%                        |
| Muted text        | `#9498A1`  | Secondary information                       |
| Foreground        | `#F4F4F5`  | Primary text                                |
| White             | `#FFFFFF`  | Artwork on dark and blue                    |
| Blueprint         | `#3B82F6`  | Focus, charts, selection                    |
| Blueprint hover   | `#60A5FA`  | Links and highlighted text                  |
| Blueprint pressed | `#2563EB`  | Shading in technical drawings               |
| Primary           | `#2563EB`  | Main action in both themes, with white text |
| Primary hover     | `#1D4ED8`  | Opaque hover fill                           |
| Primary pressed   | `#1E40AF`  | Opaque pressed fill                         |
| Blueprint muted   | `#1C2B40`  | Selected navigation                         |
| Success           | `#4ADE80`  | Successful operation                        |
| Warning           | `#FBBF24`  | Warning                                     |
| Error             | `#F87171`  | Failure                                     |

Give each page or open dialog at most one dominant action. Use the default blue button for that action and secondary, outline or ghost buttons for supporting actions. Use the white `inverse` variant on the blue unsaved changes bar and the landing page’s closing sheet. Keep destructive actions red.

On read-only pages, show blue through the active navigation item, links or a meaningful drawing. Keep focus rings, progress and small checked controls blue. Use muted blue for selections and the current step in a form. Pair color with a label, icon, shape or change in weight.

## 5. Surface architecture

Create depth through material-like shading, fine borders and controlled luminance differences. The sidebar blends into the outer shell. The main workspace is a single visibly rounded inset surface, brighter than the shell. Contextual panels may be separated by a divider rather than nested cards.

| Layer          | Gradient or treatment                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| Shell          | 145deg, `#141519` to `#0C0D0F`                                                                                        |
| Workspace      | 145deg, `#1C1E23` to `#15171B`                                                                                        |
| Elevated       | 180deg, `#25272E` to `#1C1E23`                                                                                        |
| Hover          | Neutral, slightly brighter surface                                                                                    |
| Selected       | Muted blue tint                                                                                                       |
| Dialog/popover | Solid elevated surface, soft shadow                                                                                   |
| Tooltip        | One step above popovers and hover (`#2E3139` dark), a firmer border and a small shadow; never the inverted foreground |

Sidebar items rest in the muted sidebar foreground and turn to the foreground on hover. The current item has a muted blue background (`bg-sidebar-accent`), a semibold foreground label and a blue icon (`text-blueprint-hover`).

Gradients should be nearly imperceptible. Do not apply gradients to every control, row or card. Avoid glassmorphism, glowing outlines, strong radial gradients and heavy shadows. Keep text contrast consistent across gradient endpoints.

## 6. Design tokens

`packages/ui/src/styles/globals.css` holds the tokens. The front matter above and the copy below match it, so change all three together. When they disagree, the stylesheet is right.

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
  --primary: var(--blueprint-solid);
  --primary-foreground: var(--blueprint-foreground);
  --primary-hover: #1d4ed8;
  --primary-pressed: #1e40af;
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
  --input-outline: #7f8189;
  --ring: #2563eb;
  --sidebar: #f0f1f3;
  --sidebar-foreground: #52525b;
  --sidebar-primary: var(--primary);
  --sidebar-primary-foreground: var(--primary-foreground);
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
  --gradient-elevated-start: #ffffff;
  --gradient-elevated-end: #f7f7f8;
  --gradient-elevated: linear-gradient(
    180deg,
    var(--gradient-elevated-start),
    var(--gradient-elevated-end)
  );
  --shadow-inset: 0 1px 2px rgb(0 0 0 / 5%);
  --popover-shadow: 0 8px 24px rgb(0 0 0 / 10%);
  --tooltip-shadow: 0 4px 12px rgb(0 0 0 / 8%);
}

.dark {
  color-scheme: dark;
  --background: #15171b;
  --foreground: #f4f4f5;
  --card: #1c1e23;
  --card-foreground: #f4f4f5;
  --popover: #22242a;
  --popover-foreground: #f4f4f5;
  --primary: var(--blueprint-solid);
  --primary-foreground: var(--blueprint-foreground);
  --primary-hover: #1d4ed8;
  --primary-pressed: #1e40af;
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
  --input-outline: #6c6f79;
  --ring: #3b82f6;
  --sidebar: #111216;
  --sidebar-foreground: #a1a1aa;
  --sidebar-primary: var(--primary);
  --sidebar-primary-foreground: var(--primary-foreground);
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
  --gradient-elevated-start: #25272e;
  --gradient-elevated-end: #1c1e23;
  --gradient-elevated: linear-gradient(
    180deg,
    var(--gradient-elevated-start),
    var(--gradient-elevated-end)
  );
  --shadow-inset:
    0 1px 2px rgb(0 0 0 / 20%), inset 0 1px 0 rgb(255 255 255 / 3%);
  --popover-shadow: 0 8px 24px rgb(0 0 0 / 25%);
  --tooltip-shadow: 0 4px 12px rgb(0 0 0 / 35%);
}

@theme inline {
  --font-sans: "Geist Variable", sans-serif;
  --font-mono: "Geist Mono Variable", monospace;
  --font-heading: var(--font-sans);
  --font-display: "League Spartan Variable", var(--font-sans);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-primary-hover: var(--primary-hover);
  --color-primary-pressed: var(--primary-pressed);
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
  --color-input-outline: var(--input-outline);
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
  --color-blueprint-solid: var(--blueprint-solid);
  --color-blueprint-foreground: var(--blueprint-foreground);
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
  --shadow-popover: var(--popover-shadow);
  --shadow-tooltip: var(--tooltip-shadow);
}

.app-shell {
  background: var(--gradient-shell);
}
.workspace-inset {
  background: var(--gradient-inset);
  box-shadow: var(--shadow-inset);
}
```

`input-outline` is stronger than `border`. Use it for scrollbars and stronger hover outlines on buttons. The `primary` fill uses `blueprint-solid`, which gives white labels a contrast ratio of 5.17:1. Use `primary-hover` and `primary-pressed` for button states. The lighter dark-mode `blueprint-hover` is for text and icons.

Keep generic `accent` neutral. Use `primary` for the main action and `blueprint` tokens for other brand interactions. Initialize the theme provider with dark as its default, not merely a dark CSS declaration. The stylesheet loads the fonts from `@fontsource-variable`, and a browser downloads one only when a page uses it.

## 7. Application shell

The rounded inset is a defining feature, not optional decoration. It holds the page: its content, tabs and contextual inspector sit inside one continuous rounded boundary. The top bar sits above it on the shell, like the sidebar: breadcrumbs on the left, lined up with the page's own left edge, and the search button on the right, shaped like a field with its shortcut, and an icon on a phone. The theme is in Settings under Appearance and in search; only screens without the shell, such as sign-in, have a theme menu. Below a nav item's own page, such as a record or a create page, the breadcrumbs end with the page's title, which truncates on one line, and the page shows a back link above its title: a muted left arrow and the name of the page it belongs to, turning to the foreground on hover. The sidebar toggle belongs to the sidebar, at the right of the logo. Collapsed, the sidebar shows only the mark, which turns into the open button when pointed at or focused. In an app with organizations, the switcher takes the logo's place, with the open organization's logo and name, or the app's mark beside **Whole app**. Collapsed, the open button is above it. On a phone, where the sidebar is hidden, the top bar starts with a menu button instead. Settings has a sidebar of its own, in the same place. Back takes the logo's place at the top, with no label over the whole list below it; collapsed, Back becomes the first icon under the open button. Settings slides in from the right, and the app slides back in from the left. The main sidebar opens it from the footer, just above the account. The bar starts at the top edge of the window, and the sidebar keeps 8px above its logo. Nav items can sit in groups, each under a small muted label in sentence case, with ungrouped items first and unlabelled; collapsed, the labels fold away and only the gap between groups remains.

```text
┌───────────────────────────────────────────────────────────┐
│ def9.     ▯     Home › Page                [Search ⌘K]  │
│ Workspace     ╭─────────────────────────────┬───────────╮ │
│               │ Page title / tabs           │           │ │
│               │                             │           │ │
│ Projects      │ Main content                │ Optional  │ │
│ Contracts     │                             │ inspector │ │
│ Registry      │                             │           │ │
│               │                             │           │ │
│ Settings      │                             │           │ │
│ Account       ╰─────────────────────────────┴───────────╯ │
└───────────────────────────────────────────────────────────┘
```

| Property            | Default                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar width       | 224px                                                                                                                                                                                                                                                                                                                                               |
| Collapsed sidebar   | 48px                                                                                                                                                                                                                                                                                                                                                |
| Top bar             | 44px, on the shell from its top edge; breadcrumbs start 24px in, level with the page; the sidebar keeps its 8px top padding                                                                                                                                                                                                                         |
| Top bar widgets     | Modules add small ghost icon buttons after the breadcrumbs or before the search button, 4px apart                                                                                                                                                                                                                                                   |
| Inset margin        | Directly below the top bar; 8px right and bottom                                                                                                                                                                                                                                                                                                    |
| Workspace radius    | 12px                                                                                                                                                                                                                                                                                                                                                |
| Workspace border    | 1px                                                                                                                                                                                                                                                                                                                                                 |
| Content padding     | 24px (`p-space-xlarge`)                                                                                                                                                                                                                                                                                                                             |
| Inspector width     | 320–360px; a two-column page's aside is 320px and moves below the main column under 48rem                                                                                                                                                                                                                                                           |
| Page                | 64rem, centered in the workspace. Full width only for content that doesn't fit otherwise                                                                                                                                                                                                                                                            |
| Narrow page         | 48rem, centered in the workspace, for forms, settings and reading                                                                                                                                                                                                                                                                                   |
| Vertical tabs       | 192px list with a 1px track on its right and a blue indicator on the open tab; across the top under 640px                                                                                                                                                                                                                                           |
| Unsaved changes bar | A solid blue pill (`bg-blueprint-solid`, white text), 24px above the bottom of the workspace inset, centered on it and staying put while the page scrolls, while a form has unsaved choices: the count, a ghost Discard and a white Save. It rises in with a short fade and scale                                                                   |
| Confirm dialog      | Every delete or remove, and signing out a session: the trigger uses the destructive button, and `ConfirmDialog` from `@def9/admin-kit` asks "Remove <thing>?", says what is lost, and runs the action from its own destructive button beside Cancel. Where the action is itself a cancellation, the safe button says what stays, such as "Keep Pro" |
| Navigation row      | 32px                                                                                                                                                                                                                                                                                                                                                |
| Table row           | 36–40px                                                                                                                                                                                                                                                                                                                                             |

Use native shadcn SidebarProvider, Sidebar with inset variant, SidebarInset and SidebarTrigger. The inset should occupy the available viewport height. Avoid nested page-level scrolling; let content and inspector scroll independently when necessary.

```tsx
<SidebarProvider
  className="app-shell h-svh min-h-0 overflow-hidden"
  style={{ "--sidebar-width": "14rem", "--sidebar-width-icon": "3rem" }}
>
  <AdminSidebar />
  <SidebarInset className="min-h-0 min-w-0 bg-transparent md:peer-data-[variant=inset]:mt-0 md:peer-data-[variant=inset]:rounded-none md:peer-data-[variant=inset]:shadow-none">
    <SiteHeader />
    <div className="workspace-inset relative flex min-h-0 flex-1 flex-col overflow-hidden border-t md:rounded-xl md:border">
      <div className="@container/main min-h-0 flex-1 overflow-auto p-space-xlarge">
        {page}
      </div>
    </div>
  </SidebarInset>
</SidebarProvider>
```

This is the frame in `packages/modules/admin/src/app/shell/layout.tsx`, shortened. SidebarInset brings its own margins and shadow, so the workspace replaces them instead of adding to them. No screen has a separate inspector panel yet; a two-column page's aside does that job. Keep the sidebar visually integrated with the shell and preserve the rounded boundary in expanded and collapsed states. On mobile, use the native sheet sidebar and a full-width workspace; move the inspector to a sheet or dedicated view.

## 8. Typography

Geist Sans is the primary interface font. Geist Mono is used for code, identifiers, versions, terminal output and technical annotations. Use tabular numerals for comparable numeric values.

League Spartan, bold, is the display font, written `font-display`. Its round, geometric letters echo the wordmark. Use it only for headings of about 32px and larger on the landing page, the directory, documentation page titles and onboarding, with slightly tight tracking. Application screens, including page titles, stay in Geist, and the wordmark stays approved artwork rather than set text.

| Element                  | Size                                 | Weight              |
| ------------------------ | ------------------------------------ | ------------------- |
| Landing headline         | 44–96px, 10% of the width on a phone | 700, League Spartan |
| Directory headline       | 40–72px, 8% of the width on a phone  | 700, League Spartan |
| Documentation page title | 36px                                 | 700, League Spartan |
| Page title               | 24px                                 | 600                 |
| Section heading          | 16px                                 | 600                 |
| Component heading        | 14px                                 | 500–600             |
| Body                     | 13–14px                              | 400                 |
| Navigation               | 13px                                 | 500                 |
| Table                    | 13px                                 | 400                 |
| Metadata                 | 12px                                 | 400                 |
| Technical annotation     | 11–12px                              | 500                 |
| Code                     | 12–13px                              | 400                 |

Use natural line heights around 1.4–1.6 for prose. Headings may use slightly tighter tracking. Avoid oversized welcome headings, all-caps body text and excessive tiny labels. Landing-page headings may be larger than application headings.

## 9. Spacing and geometry

Use compact spacing on a 4px grid, always through these tokens:

| Token           | Size | Use                                         |
| --------------- | ---- | ------------------------------------------- |
| `space-xsmall`  | 4px  | Label to input, title to description        |
| `space-small`   | 8px  | Items in a row, list rows                   |
| `space-medium`  | 12px | Form fields, parts of one section           |
| `space-large`   | 20px | Page title to content                       |
| `space-xlarge`  | 24px | Page padding, between sections              |
| `space-xxlarge` | 32px | Around a standalone screen, such as sign-in |

Write them as classes, such as `gap-space-small`, `px-space-large` or `-mx-space-small`. Avoid numbers such as `p-4`. Pick the step by its use, and don't change it at breakpoints without a reason. shadcn's components keep their own inner padding. Compact controls use 8–12px internal padding. Align text baselines and icon centers. Prefer 6px control radii, 8px panel radii and 12px workspace/dialog radii. Pills are reserved for compact semantic tags, not general buttons.

## 10. Component standards

| Component                 | Guidance                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button                    | 32px tall, like every control, and 44px on a touch screen; `lg` (36px) only for a lone action, 6px radius; blue primary, white inverse on blue, neutral secondary, ghost tertiary. Destructive is red text on a faint red tint, never solid red                                                                                                                              |
| Input / Select            | 32px tall, 44px on a touch screen, clear label, visible focus and error state                                                                                                                                                                                                                                                                                                |
| Checkbox / Radio / Switch | Neutral outline when off. Checked, mixed, and on states use `blueprint-solid` with a `blueprint-foreground` checkmark, dash, dot, or thumb.                                                                                                                                                                                                                                  |
| Switch                    | A 20×14px pill on a 36×20px track, or 14×10px on a 28×16px track for the small size. Leave 2px inside the border.                                                                                                                                                                                                                                                            |
| Avatar                    | Initials and group counts share the same muted blue fill, text color and circular edge. An organization's is a square with 6px corners, and shows its whole logo on white.                                                                                                                                                                                                   |
| Sidebar                   | Native grouped navigation, compact rows, muted icons, restrained selected state                                                                                                                                                                                                                                                                                              |
| Card                      | Use only for genuinely distinct content; subtle border and 8px radius                                                                                                                                                                                                                                                                                                        |
| Table                     | Horizontal dividers, compact rows, aligned numeric columns, accessible sorting                                                                                                                                                                                                                                                                                               |
| Tabs                      | Page tabs: underline with a blue indicator. Segmented tabs (a view switch): a compact box (1px `border`, 6px radius, field fill), with a muted blue fill and semibold blue text on the open segment; 32px tall like a field, with an icon button beside them as an outline button of the same size                                                                           |
| Step guide                | A setup in order: numbered steps across the top, two to a row when narrow, with the open one below. Say each status in words. The count, then Back and Next, stay in a footer. Open the first step that needs someone                                                                                                                                                        |
| Confirm dialog            | 12px radius, solid elevated background, 6px blur over a dimmed backdrop, accessible focus management                                                                                                                                                                                                                                                                         |
| Dropdown / Popover        | 8px radius, soft shadow, compact keyboard-friendly rows                                                                                                                                                                                                                                                                                                                      |
| Tooltip                   | Brief contextual help; never the sole source of essential information                                                                                                                                                                                                                                                                                                        |
| Badge                     | Small, muted, meaningful semantic label                                                                                                                                                                                                                                                                                                                                      |
| Progress                  | Thin tracks, clear labels and accessible values                                                                                                                                                                                                                                                                                                                              |
| Icons                     | Hugeicons free set through `Icon` from `@def9/ui/components/icon`, generally 16px, stroke 2. The logos of services people sign in with come from `ProviderMark`, in their owners' colors                                                                                                                                                                                     |
| Command                   | Command palette with visible keyboard shortcut and searchable actions                                                                                                                                                                                                                                                                                                        |
| Skeleton                  | For data that is loading; the logo loader is for code. Match the real content geometry. Mix 9% Blueprint Blue into the accent surface. Move one translucent edge at the same angle as a block.                                                                                                                                                                               |
| Alert                     | A persistent message. Use info, success, warning or error with a screen reader label and 3px colored line inset on the left. Omit the leading icon by default. An optional SVG matches the line color. Keep the surface, border and text neutral. Always set a severity in the admin. The action sits at the right of the text on a wide admin page, and under it elsewhere. |
| Toast                     | Brief feedback with the same inset line as alerts. Omit the leading icon and name the outcome in text. Keep errors discoverable in context.                                                                                                                                                                                                                                  |
| Separator                 | Prefer over unnecessary enclosing cards                                                                                                                                                                                                                                                                                                                                      |

The admin's search dialog uses `Command` from `@def9/ui`. Card, Progress and Popover aren't in `@def9/ui` yet, and neither is a dialog for anything but confirming. Follow the table when adding one.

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

When people can also sign in with a service such as Google, its button comes below the form, after a rule with "or" in the middle. Each is an outline button as large as the form's own, with the service's mark before **Continue with Google**. The page people come back to uses the same layout: the loader, or what went wrong and one button back.

In an app with organizations where anyone may sign up, **Create an account** is a link below the form. It swaps the form for one that starts with the name, with **Sign in instead** below it. An organization's own address doesn't offer it, because a new account couldn't open the organization without an invite.

After the first admin is made, the same layout asks whether the app may share anonymous usage data with Def9, with one switch and Continue. The settings page has the same switch, which saves at once.

The illustration uses the same pieces as the landing page: admin, organizations and a blue auth, each in its own shape, and a dashed blue piece for the reader's own module. When they stack, the dashed piece is at the bottom and auth is on top. Keep the 18-second Assembly, Relay and Orbit loop mounted through theme and form changes. Reduced motion shows the static diagram and skips the 200ms form entrance.

### An organization's own pages

Inside an organization, on its sign-in page and on an invite to it, the page carries the organization's name and logo, and never the app's. The colors, type and layout stay the app's.

- **Sign-in** is the form alone in the middle of the grid, without the split, the wordmark or the illustration. The name is at the top left, and the logo, 56px, above a heading that says the name too: **Sign in to Harbor Coffee**, or **Sign in to join Harbor Coffee** on an invite, with one sentence on what they're invited to.
- **The browser tab** has the page's name, then the organization's, with its logo as the icon. Without a logo, the icon is the first initial in `primary-foreground` on `primary`.
- **Loading** shows a plain ring, so the app's logo never flashes before the organization's.
- **A page that isn't one organization's**, such as the list of them all, keeps the app's own brand.

### Technical content

Use Geist Mono for filenames, commands and code. Provide copy actions for snippets where useful. Syntax highlighting should be restrained, readable and theme-aware. Preserve horizontal scrolling for long code lines.

Navigation labels such as Projects, Contracts, Builds, Registry and Releases are illustrative; actual routes and capabilities must follow the product specification.

## 12. Blueprint visual language

Def9 is an app you assemble, so its drawings show assembly: blocks on a sheet, seen from above at a 2:1 angle. Every line means something. Keep them quiet enough that people notice the work first and the drawing second.

### What the lines mean

| Drawn as                            | Means                                                                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Solid graphite block                | A module that's installed. It's a puzzle piece, with tabs and sockets that lock into its neighbors                                                                                               |
| Dashed outline                      | Something that isn't there yet: a module to add, an empty list, a missing page                                                                                                                   |
| Blue block                          | The one block the drawing is about. One per drawing, never two. White on the blue sheet that ends the landing page. On the menu's blue sheet, soft blue in dark mode and deep blue in light mode |
| Blue piece locked into another      | An extension, in the module it adds to                                                                                                                                                           |
| Object with straight or round edges | Something that isn't a module: a terminal, a database, a server, a list of settings. What the page is about is blue                                                                              |
| Leader with a dot                   | A label for the block the dot sits on. It runs straight up or down from the block's top, clear of its icon, to the middle of the label                                                           |
| Dashed piece with sides             | Room for a module of the reader's own. Its outline is blue in the hero, which invites them to build one                                                                                          |
| Faint outlines of pieces            | The modules around the one that's missing, on the directory's last card                                                                                                                          |
| Dashed line across the sheet        | A construction line, on the edges of the footprints it lines up                                                                                                                                  |
| Faint square grid                   | The sheet itself                                                                                                                                                                                 |

Use the same meaning everywhere. A dashed outline is never decoration.

### Parts

| Part                                  | Where                             | Use                                                                                                                                                        |
| ------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Block`, `Footprint`                  | `@def9/ui/components/block`       | An installed module and an empty place for one, inside an `<svg>`                                                                                          |
| `BlockWalls`, `BlockTop`, `BlockEdge` | `@def9/ui/components/block`       | The parts of a block, for a drawing where blocks meet. Draw every block's walls before any top                                                             |
| `BlockDrawing`                        | `@def9/ui/components/block`       | One block or footprint by itself                                                                                                                           |
| `EmptyState`                          | `@def9/ui/components/empty-state` | A page with nothing to list yet: a projected outline above a dashed footprint. Use a folder for an empty collection or a search icon for filtered results. |
| `blueprint-sheet`                     | `globals.css`                     | The drafting grid behind a page's opening or a screen that stands alone                                                                                    |
| `blueprint-sheet-clear`               | `globals.css`                     | The same grid, clear in the middle where a form sits                                                                                                       |

- A block's top is 152 by 76 units and its side is 24. Lines stay 1px at every size, so a small block and a large one look like the same drawing.
- Every block, footprint and layer is a puzzle piece, and nothing else is. A module keeps one shape everywhere, set in `apps/docs/src/lib/modules.ts` and drawn into the sign-in artwork in `packages/ui/assets/source/modules`, and a drawing without a module uses the default shape in `@def9/ui/lib/piece`.
- A block carries its module's admin icon, laid flat on its top.
- The grid is 24px, 1px lines at 8% opacity in `sidebar-foreground`. It always fades. Set where with `--sheet-fade`.
- Labels on a drawing are real text or real buttons, never text inside the image. Code on an object, such as the command on the CLI's terminal, is part of the drawing, not a label. Hide the drawing itself from screen readers.
- Write only what's true. Counts and routes on a drawing come from the contracts.

### How much, on which page

| Page                                        | Blueprint                                                                                                                                                                                                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing page                                | The full drawing: blocks, construction lines, grid                                                                                                                                                                                                                                             |
| Documentation                               | The grid behind the title. Beside it, a drawing of what the page is about: a module's block, or an object such as a terminal. They're in `apps/docs/src/components/header-drawing`. A new page gets one only if it's about something you can draw                                              |
| The directory                               | The grid behind the headline. Then a card each, with a small drawing: a module's block, an extension as a blue piece in the module it adds to, or an adapter as a plain slab with its icon. Other authors' modules have no icon. Last, a dashed piece for the reader's own, among faint others |
| Admin sign-in and first-admin setup         | The module illustration and its grid in the left panel, as in section 11. An organization's own sign-in page has only the grid, like the row below                                                                                                                                             |
| Other account, access and error screens     | The grid, clear around the form or message                                                                                                                                                                                                                                                     |
| Empty lists                                 | In a section that shares its page, `EmptyState` with `layout="stacked"`: the drawing on the grid, above a heading and one sentence. The compact row, one drawing beside the sentence, is for small places such as a dialog or a narrow column                                                  |
| An admin page with nothing else on it       | `EmptyState` with `layout="page"`: a large drawing on the grid, in the middle of the page, above a heading, one sentence and the buttons. The piece carries the icon the page has in the sidebar. The main button comes first, and at most one outline button follows it                       |
| Loading                                     | The Def9 loader, which draws its own guides. A plain ring on an organization's own pages                                                                                                                                                                                                       |
| Tables, forms, records, settings, long text | None                                                                                                                                                                                                                                                                                           |

Do not tile blueprint patterns across operational tables, forms or every application surface. Do not use the logo as a repetitive decorative building block. Avoid the props of a blueprint, such as title blocks, drawing numbers, revision stamps, compass roses, paper texture and handwriting. They dress a page up without saying anything about it.

## 13. Documentation and landing page

Use Fumadocs' native navigation, search, sidebar, table of contents, code blocks and MDX components. Share the application typography, palette and brand assets while preserving documentation-specific readability. Use a comfortable reading width around 65–80 characters.

The page uses Fumadocs' `spacious` layout: it sits in one rounded inset on the shell, 12px like the admin's workspace, with the sidebar on the shell beside it. The page's own menu, at the top right of the inset, holds the theme.

Use the switcher above search to choose Framework, Modules, Client SDK, CLI or Reference. The sidebar lists only that section's pages. Group names are 12px, weight 600 and in the foreground. The group containing the current page opens automatically. The current section and page have a blue icon (`blueprint-hover`) in the switcher, its open menu and the sidebar. In Modules, each module has its admin icon. The switcher only opens docs pages, so Modules opens at Auth, and the sidebar's first link there leads to the directory.

The landing page header has three menus, Framework, Modules and Tools, and two plain links, Directory and Reference. Keep it that short: a new section joins a menu instead of adding one. At 1024px and wider, Framework and Modules open a linked overview, with the section's finished drawing on a solid blue sheet, and two lists of up to four shortcuts. Tools gives the Client SDK, Admin UI and CLI a card each, with three shortcuts under it. Choose the pages people need most; the sidebar and search hold the rest. The drawing's blocks follow the theme: white with a deep blue accent block in light mode, graphite with a soft blue one in dark mode. Keep commands in Geist Mono and guide names in Geist Sans. The active trigger has a muted blue background and a blue chevron. The link to the current page has the same background while no menu is open. Below 1024px, the same links open in an accordion without the drawings, and the current page has a blue icon. Following a link closes its menu. Keep the selected heading in view when changing sections, and return focus to the menu button on Escape. Search and the theme switch stay in the Fumadocs header.

The landing page demonstrates the product instead of describing it:

1. **Hero.** The headline says what Def9 does in two lines, the first in gray: "Install features. Write what's yours." The page title says what Def9 is, for people who find it in search. Below it, the visitor installs modules onto the drawing, and one bordered panel beside it shows the command and the lines it changes in `def9.config.ts`: new lines on a blue tint, the line it replaces in gray. Beside Get started, a split outline button hands the first steps to a coding agent: Build with Claude, then a menu with Claude Code, Codex and Copy prompt. It offers only agents whose link fills in the prompt without sending it. Auth is there from the start, because `def9 create` installs it. Every module is a puzzle piece that locks into the ones beside it, and the outer edge keeps its tabs and sockets, so there's always room for more. The fourth place is a dashed piece for the visitor's own module, linked to the tutorial. With every available module in, the pieces, their footprints and the construction lines close into one app. Each block slides in from its own side, along the construction lines, and leaves the same way. That plays once by itself when the drawing comes into view, with the puzzle piece last. Only then do all four close, one blue line is drawn around them, and it rests there. A label appears only after its own block lands, and moves with it. At rest the four labels line up in a row above the drawing and a row below, on a phone too. A cell in front of each name shows a tick, a plus or, for the visitor's own module, an arrow. After that the visitor takes modules out and puts them back, or starts over. It never loops.
2. **One module, taken apart.** The contract, the layers Def9 makes from it and the code you write, in the order a request goes through them. Pointing at a layer lights its edges and marks the lines of the contract it comes from. The code is graphite and white with function names in blue, and the marked lines are tinted blue behind it. The last layer is the code the reader writes: a dashed slab with a blue pencil, since Def9 doesn't make it.
3. **The parts nobody wants to rebuild.** A column for each module, with its block and what it saves the reader from building, then a dashed puzzle piece for their own. It doesn't say how many modules there are.
4. **Why not a boilerplate?** A heading, two sentences and a link to the comparison, with no drawing. Beside them, a bordered panel shows `npx def9 upgrade` and what the reader does after it. The panel goes under the text below 1024px. It answers what people who searched for a boilerplate ask first, and the docs page holds the rest.
5. **The start.** A blue sheet, darker toward its lower corner, with one white inverse button to the install guide and the three steps every app goes through: create it with auth, add a module, write your own. It's the site's one blue surface, so nothing else uses a blue background this large. On it, the auth block turns white and the others stay graphite.
6. **The footer.** The license beside three short lists of links: guides, comparisons and the project. Then the logo as wide as the page, faint and cut off by the bottom edge. Its mark keeps turning like the loader's, and stays still under reduced motion. It's the one place the logo is this large.

Use generous whitespace and a strict layout grid. Avoid generic feature-card walls, inflated claims, decorative metrics and duplicate calls to action. Only show installation commands or APIs that actually exist. Only modules people can install get a solid block, a count or an Add button on the site. Planned ones belong on the roadmap page. Feedback is the sample app's module, not one Def9 ships, so the site doesn't present it.

### The directory

The directory of modules, extensions and adapters, at `/directory`, is a page of its own, with the landing page's header, width and footer. It has four parts:

1. **The opening.** Two short sentences say what a module and an extension do, the first in gray. Under them, how to add one. At the right, three gray modules are joined, and a blue extension slides onto one of them once. Below 1024px, the drawing goes above the words, at 208px. The opening stays short, so the first cards show without scrolling.
2. **The search and filters.** One row, in line with the cards below it: a search as wide as a card, the category, then All, Modules, Extensions or Adapters at the right. On a phone, those four fill a row of their own. The list changes with every letter, and says how many cards are left. The address keeps the choice, so people can share it, and Back returns to it.
3. **The cards.** One list for modules, extensions and adapters, by category, with the adapters last, three to a row from 960px. Keep them small, because the list grows. Each reads like a package in a registry. Its name comes first, with its npm name under it and the drawing beside both at 44px. An author can pick a Hugeicons icon for their piece. Its shape and color aren't theirs to pick, and neither is a logo, so the cards stay one set. The drawings are graphite, so a page full of them stays quiet, and the type badge is the card's one bit of blue. Then one sentence, and a line with two badges: its category in gray at the left, and its type at the right edge, blue for a module, solid blue for an extension and plain for an adapter. Each keeps its side, so people can compare them down a column. After its category, plain text says who makes it, such as By Def9, on every card. At the top right, small and gray, is its npm downloads in the last month, shortened as in 1.2K. A package without any has nothing there, never a zero. There's no Official, Community or Verified badge, because the name already says it and nobody checks the other packages' code. A package that's deprecated, doesn't support the current Def9 or has had no release in a year says so in one amber badge on a line under its sentence, and goes after the others in its category. Nothing marks a package that has no such problem. What an extension adds to and needs is on its own page, not here, because one longer card leaves the rest of its row half empty. A search still finds it by those. The last line is the command, as one wide button that copies it. The whole card leads to the package's page in the directory, and its border gets stronger on hover. When nothing matches, the empty state says so and clears the search and filters. The last card is for the reader's own: a dashed piece where one is missing among the others, under two links to build a module or an extension. It's only there with the whole list.
4. **List your own.** The three things an author does, numbered because they go in that order, beside the `package.json` to write, whose long lines wrap. Then the page's one blue button, which leads to the guide, and a link to the files of every listed package.

Every package has a page of its own at `/directory/<id>`, the same for each author, so a card never leads somewhere Def9 doesn't write. It's one narrow column. The header is like a docs page's: the name, what the package does, its badges, who makes it and its downloads in words, with a 136px drawing on the grid at the right, or above the name on a phone. The package's own piece is blue there. Its blue button opens the package's docs, when it has any. Beside it, its code and npm are ghost buttons with only an icon, each named by a tooltip. Below are what to install first, the command, its version with the date and the Def9 versions it works with, how to use it and what it adds to. How to use it comes from the README of each of Def9's own packages. Another author's README stays on npm. Search engines leave these pages out, because the docs answer the same searches and say more.

Cards suit this page because each one is something to install, and people compare them. The blue sheet stays on the landing page.

### The API reference

The reference an app serves at `/api/docs` is Scalar with Def9's tokens, fonts and favicon. The sidebar sits on the shell and the content in the 12px inset, which stays put while the page scrolls. The app's title is the one League Spartan heading, with the grid behind it. The current item is tinted blue, and Test and Send are the dominant actions. Code follows the theme. Scalar draws the rest, so don't replace its components or layout.

## 14. Motion

| Interaction                               | Duration                                                                                                                                                                                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hover and press                           | 100ms. A pressed button moves down 1px                                                                                                                                                                                                                                   |
| Select                                    | 100ms                                                                                                                                                                                                                                                                    |
| Switch thumb                              | Slide in 150ms with a short stretch on press. Skip both effects for reduced motion.                                                                                                                                                                                      |
| Dropdown                                  | 150ms                                                                                                                                                                                                                                                                    |
| Confirm dialog                            | 100ms                                                                                                                                                                                                                                                                    |
| Sheet                                     | 200ms, with its backdrop at 150ms                                                                                                                                                                                                                                        |
| Unsaved changes bar                       | 300ms, `cubic-bezier(0.16, 1, 0.3, 1)`                                                                                                                                                                                                                                   |
| Sidebar collapse                          | 200ms                                                                                                                                                                                                                                                                    |
| Empty state                               | Project the missing piece from its footprint and trace the edge once in 1.56s. Leave the finished drawing visible.                                                                                                                                                       |
| Skeleton                                  | A soft sweep every 2s while loading. Keep the tinted shapes static for reduced motion and print.                                                                                                                                                                         |
| Documentation header drawing              | Each page shows one action related to its subject, such as a command being typed or two modules locking together. Play once on arrival, finish within 3 seconds and replay on hover or tap after it settles. Show the finished drawing in print and with reduced motion. |
| A block sliding onto its footprint        | 800ms, `cubic-bezier(0.16, 1, 0.3, 1)`, and 260ms to slide off again. Landing page only                                                                                                                                                                                  |
| The hero's blocks closing into one app    | 700ms, 1.2s after the last block starts in, then a line drawn around them in 1.2s                                                                                                                                                                                        |
| Switching to or from the settings sidebar | 200ms, 12px slide with a fade, `cubic-bezier(0.16, 1, 0.3, 1)`                                                                                                                                                                                                           |

Use restrained opacity, color and transform transitions with ease-out for entrances. Avoid bouncing, floating decoration, animated gradients and unnecessary layout motion. Respect prefers-reduced-motion and remove nonessential animation when requested.

Use the Def9 loader in `packages/ui/assets/source/def9-loader.svg` for startup and lazy loading. The startup splash shows a single centered animation until the sign-in screen or workspace is ready. Lazy pages and panels use `Loader` from `@def9/ui/components/loader` in their existing layout. Show the static artwork when reduced motion is enabled. In an app with organizations, both are a plain 32px ring, turning once in 800ms, until the admin for the whole app opens.

## 15. Accessibility and responsive behavior

Target WCAG 2.2 AA. Verify text contrast of at least 4.5:1 for normal text and 3:1 for large text; ensure meaningful non-text controls and focus indicators have sufficient contrast. The subtle decorative border token is not automatically sufficient for identifying interactive controls: strengthen control boundaries where needed. Keep control borders 1px wide. Text inputs, text areas, selects and unchecked choices use the subtle `border` token at rest and a Blueprint Blue ring on keyboard focus. Pair a strong focus ring with a visible check, dot or thumb for selections. Test actual rendered gradients, states and foreground/background combinations.

Use visible keyboard focus, semantic landmarks, proper labels, accessible names for icon-only controls, logical tab order and native keyboard interactions. Give buttons that repeat in a list a name that says which row they act on, starting with their visible text, such as "Revoke Backups". Do not rely on color alone. Provide text or icons for status, chart summaries and accessible error messages. Maintain at least 24px target sizes or appropriate spacing under WCAG exceptions; prefer larger touch targets on mobile.

Never leave keyboard focus on nothing. A button keeps it while it's disabled, a new form focuses its first field, and the admin moves it to the next row, the previous control or the page's title when the control that had it goes away. A focus ring needs a contrast of at least 3:1 against what's around it, in both themes. With reduced motion, animations end at once and never loop, because a loop that short flashes. `bun run check:keyboard` checks the admin for all of this except the contrast.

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
- [ ] Gradients are subtle and neutral. The primary action stands out from muted blue selections.
- [ ] Components use shared shadcn primitives and semantic tokens.
- [ ] Typography, spacing and radii follow the system.
- [ ] Real product workflows and data drive the layout.
- [ ] Loading, empty, error, disabled, hover and focus states are handled.
- [ ] Keyboard navigation, contrast, reduced motion and responsive reflow are tested.
- [ ] Documentation and application share the same identity.
- [ ] Dashed means not there yet, solid means installed, and one block at most is solid blue.

## 18. Coding agent directive

All Def9 interfaces must follow Graphite Blueprint. Dark mode is the default. Use graphite surfaces, high-contrast typography and Blueprint Blue for primary actions and navigation. Create depth through subtle tonal gradients, surface separation, fine borders and minimal shadows. Use a Linear-inspired inset workspace architecture with a clearly visible rounded content container. Prefer shadcn/ui primitives, Hugeicons, Geist Sans and Geist Mono. Prioritize functional layouts, compact controls, keyboard accessibility and consistent design tokens. Avoid generic SaaS templates and AI-generated visual conventions.

Before implementing a screen, inspect existing components and product requirements. Reuse established primitives and tokens. Do not introduce new visual conventions without a reason. When requirements conflict, preserve functionality and accessibility, and document the decision.

## 19. Specification status

This document describes what is built. The colors, spacing, radii and motion match `packages/ui/src/styles/globals.css` and the components in `packages/ui`, `packages/admin-kit` and `apps/docs`. Where it describes something that isn't built yet, it says so. When a change to an interface alters a rule or a value here, update this document in the same change. Approved logo source assets are separate from this document.
