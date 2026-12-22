import { darkTokens, lightTokens } from "./tokens.ts"

const declarations = (tokens: Record<string, string>) =>
  Object.entries(tokens)
    .map(([name, value]) => `${name}: ${value};`)
    .join(" ")

/** Scalar's variables, set from the Def9 tokens. Both themes share them. */
const variables = `
.light-mode, .dark-mode {
  --scalar-font: "Geist Variable", sans-serif;
  --scalar-font-code: "Geist Mono Variable", ui-monospace, monospace;

  --scalar-radius: 6px;
  --scalar-radius-md: 6px;
  --scalar-radius-lg: 8px;
  --scalar-radius-xl: 12px;
  --scalar-radius-2xl: 12px;

  --scalar-background-1: var(--surface-inset);
  --scalar-background-2: var(--card);
  --scalar-background-3: var(--surface-elevated);
  --scalar-background-accent: var(--blueprint-muted);
  --scalar-color-1: var(--foreground);
  --scalar-color-2: var(--muted-foreground);
  --scalar-color-3: var(--muted-foreground);
  --scalar-color-accent: var(--blueprint-hover);
  --scalar-border-color: var(--border);
  --scalar-focus-color: var(--ring);
  --scalar-link-color: var(--blueprint-hover);
  --scalar-link-color-hover: var(--blueprint-hover);
  --scalar-tooltip-background: var(--popover);
  --scalar-tooltip-color: var(--foreground);
  --scalar-scrollbar-color: var(--input-outline);
  --scalar-scrollbar-color-active: var(--muted-foreground);

  --scalar-button-1: var(--blueprint-solid);
  --scalar-button-1-hover: var(--primary-hover);
  --scalar-button-1-color: var(--blueprint-foreground);

  --scalar-sidebar-background-1: var(--sidebar);
  --scalar-sidebar-color-1: var(--foreground);
  --scalar-sidebar-color-2: var(--sidebar-foreground);
  --scalar-sidebar-color-active: var(--foreground);
  --scalar-sidebar-border-color: var(--border);
  --scalar-sidebar-item-hover-background: var(--accent);
  --scalar-sidebar-item-hover-color: var(--foreground);
  --scalar-sidebar-item-active-background: var(--sidebar-accent);
  --scalar-sidebar-indent-border: var(--border);
  --scalar-sidebar-indent-border-hover: var(--input-outline);
  --scalar-sidebar-indent-border-active: var(--blueprint-hover);
  --scalar-sidebar-search-background: var(--secondary);
  --scalar-sidebar-search-color: var(--sidebar-foreground);
  --scalar-sidebar-search-border-color: var(--border);

  --scalar-color-green: var(--success);
  --scalar-color-blue: var(--blueprint-hover);
  --scalar-color-yellow: var(--warning);
  --scalar-color-orange: var(--warning);
  --scalar-color-red: var(--error);
  --scalar-color-purple: var(--muted-foreground);
  --scalar-color-danger: var(--error);
  --scalar-color-alert: var(--warning);

  --scalar-code-keyword: var(--blueprint-hover);
  --scalar-code-function: var(--blueprint-hover);
  --scalar-code-property: var(--foreground);
  --scalar-code-string: var(--blueprint-hover);
  --scalar-code-number: var(--warning);
  --scalar-code-builtin: var(--warning);
  --scalar-code-comment: var(--muted-foreground);
  --scalar-code-punctuation: var(--muted-foreground);
}
`

const page = `
::selection { background: var(--blueprint-muted); color: var(--foreground); }

/* One title, set as the documentation sets its page titles. */
.introduction-section h1 {
  font-family: "League Spartan Variable", "Geist Variable", sans-serif;
  font-size: 2.25rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

/* The drafting grid behind the title, gone before the text it would sit under. */
.introduction-section { position: relative; isolation: isolate; }
.introduction-section::before {
  content: "";
  position: absolute;
  inset: 0 0 auto;
  height: 15rem;
  z-index: -1;
  background-image:
    linear-gradient(to right, var(--sidebar-foreground) 1px, transparent 1px),
    linear-gradient(to bottom, var(--sidebar-foreground) 1px, transparent 1px);
  background-position: center top;
  background-size: 1.5rem 1.5rem;
  mask-image: radial-gradient(ellipse 55% 100% at 68% 0%, var(--foreground), transparent);
  opacity: 0.08;
  pointer-events: none;
}

/* Blue marks the current page, as in the admin and the documentation. */
.scalar-sidebar-button[aria-selected="true"],
.scalar-sidebar-button[aria-current="page"] { font-weight: 600; }

/*
 * The workspace is one rounded inset on the shell that holds the sidebar. The
 * page scrolls as a whole, so the frame stays put and the shell covers what
 * passes beyond it.
 */
@media (min-width: 1024px) {
  .references-layout { background: var(--sidebar); }
  .t-doc__sidebar { border-right-width: 0; }
  .references-rendered { margin: 8px 8px 8px 0; }
  .references-rendered .context-bar { top: 8px; }
  .references-layout::after {
    content: "";
    position: fixed;
    inset: 8px 8px 8px var(--refs-sidebar-width, 288px);
    z-index: 20;
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 0 0 9px var(--sidebar);
    clip-path: inset(-9px -9px -9px 0);
    pointer-events: none;
  }
}
`

/** The reference's colors, type and frame, in Def9's design system. */
export const referenceStyles = [
  // Scalar draws the selected request card dark in a light page. Def9's code
  // blocks follow the theme, so the card takes the light tokens back.
  `.light-mode, .light-mode .dark-mode { ${declarations(lightTokens)} }`,
  `.dark-mode { ${declarations(darkTokens)} }`,
  variables,
  page,
].join("\n")
