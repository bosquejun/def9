---
version: 1
slug: "src-app-home-page-tsx"
primary_target: "src/app/(home)/page.tsx"
related_targets: []
---

# Landing page

Mode: Persuade. Audience: solo TypeScript developers deciding whether to try Def9, often from a link in an editor or README. Action: open the install guide. Proof: the real config file, route table, contract and counts, all read from code at build time. No users, testimonials or benchmarks exist, so none appear.

Confirmed with the user: the hero is "Install it yourself", built from the sign-in page's blocks. The blueprint stays around the work, so tables and forms stay clean. Avoid anything that feels generated.

## Direction contract

THESIS: Def9 is an app you assemble, so the hero is the assembly. The visitor installs modules onto a drawing and the real config changes. It refuses the framework-site default of a centred headline over a glowing terminal and feature cards.

OWN-WORLD: Graphite Blueprint. Graphite blocks with 1px edges on a faint square drafting grid, crossed by dashed 2:1 construction lines that run off the sheet. A dashed outline means not there yet, solid means installed, and blue marks the one that leads. League Spartan headline, Geist text, Geist Mono for code only.

STORY: They understand that features install one at a time into one app, see that one contract produces the layers of a module, see what the modules save them from building, and open the install guide.

FIRST VIEWPORT: The headline, "Install features. Write what's yours.", takes two lines across the top, the first in gray. Under it on the left: what Def9 is in one larger sentence, what a module ships in a smaller one, the Get started button, then one bordered panel with the last command and the lines it adds to or replaces in def9.config.ts, on a blue tint and in gray. The panel keeps one height, so adding a module moves nothing. On the right, the plate fills two thirds of the width: auth in blue at the front, dashed footprints for organizations and admin with an Add button on a leader line, all of them puzzle pieces with tabs and sockets that lock together, and a dashed piece as the fourth for the visitor's own module, labelled Build your own and linked to the tutorial. Once half the drawing is in view, organizations and then admin slide in by themselves, each from its own side along the construction lines, one time per page load. The puzzle piece comes last. Only then do all four close together, and one blue line is drawn around them. Each label appears after its own block lands, its leader first, and moves with the block. It rests there. A click on a module ends the sequence, and pointing at a label or focusing it holds it. A quiet Start over button beside the operations count goes back to auth only and doesn't replay. With reduced motion, the closed app shows straight away.

FORM: Interactive axonometric drawing, then an exploded view, then a parts schedule. seed: none (pinned) "Consider using as inspiration to have a cool landing page specially the hero section", and the chosen option "Install it yourself".

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Constraints

Code-led: no image generation here. Fumadocs' own navigation, search and theme switch stay. The changed lines must match what `def9 create` and `def9 add` write. A test compares them.
