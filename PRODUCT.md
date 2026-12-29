# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: solo and indie developers shipping side projects.** They know TypeScript and want building blocks (auth, billing, admin, waitlist) they can install one at a time, instead of a starter kit they can't take apart. They come to Def9 through the README, the docs, the CLI and their editor, often with a coding agent working beside them.

**The same developer, running their app.** The person who works in the generated admin (`@def9/admin`) is the developer themself: moderating feedback, managing users, roles and password resets. They are technical, work alone and have little time. Design the admin for them, not for non-technical operators or clients.

**Coding agents** are a first-class reader of the CLI output, errors, `AGENTS.md` and `llms.txt`. Predictable patterns and structured messages are part of the product.

## Product Purpose

Def9 (pronounced "define") is a TypeScript framework for SaaS apps: install auth, teams, billing and an admin as modules instead of maintaining a boilerplate. It is open source and made for solo developers. A module packages its Zod contract, server behavior, data and optional admin screens. The app selects its modules and providers in `def9.config.ts`.

## Positioning

**A TypeScript framework for SaaS apps, with auth, teams, billing and an admin as modules you install instead of a boilerplate you maintain.** Never call it a starter kit: it has no email, and no pages for the app's own customers.

The promise is building your SaaS one feature at a time. Its test is adding a second feature to a working application without rebuilding its admin, permissions, transport or data access.

Start with developers who maintain their own products. Small agencies and internal tool builders are secondary audiences. Preserve an independent open-source core under [MIT](LICENSE). Commercial services are a future decision.

## Operating Context

- **Developing.** Support existing ES module projects and new apps. The CLI compiles TypeScript, validates configuration and describes contracts as JSON. [Distribution](docs/def9/distribution.md) distinguishes checkout commands from published packages.
- **Running.** The preview supports real data on one server: one Node process with Fastify, SQLite, HTTPS in front and daily backups. REST lives under `/api/v1`. The optional React admin lives at `/admin`. The client also works without React.
- **Evaluating.** The documentation site in `apps/docs` opens with a landing page where a visitor installs modules into a real config file. It exists to get them to the install guide. A new developer should install a feature and build their own module from the docs alone. Test with ten independent developers before expanding infrastructure.

## Capabilities and Constraints

- Core contracts remain independent of the transport and UI. The app coordinates modules through providers, bindings and listeners. Document required peers.
- Runtime input and output validation, access checks and tenant isolation apply to each operation. Declare rate limits where needed.
- Coding agents use the same contracts and scriptable tools as people. Runtime MCP tools, source ejection, other hosts and databases are outside this preview.
- See the [release specification](docs/specs/v0.1/README.md) for acceptance gates and the [decision map](.scratch/preview/map.md) for what was decided.

## Brand Commitments

- **Name:** "Def9" in prose, `def9` in code and commands, `@def9/*` for packages. Pronounced "define".
- **Tagline:** _Def9 once. Ship everywhere._ Use it only in playful spots, never as a description.
- **Personality:** confident, built for developers, a tool rather than a corporation.
- **Voice by surface:** product UI, CLI output and error messages are plain and exact. Marketing (landing page, README hero, social) may be confident and playful. Approved copy is in [docs/def9/brand.md](docs/def9/brand.md).
- **Look:** Graphite Blueprint, quiet on every page. Def9 is an app you assemble, so its drawings show modules as blocks on a drafting sheet. [DESIGN.md](DESIGN.md) §12 says what each line means and how much each page gets.
- **Assets:** the module illustrations in `packages/ui/assets/source/modules/`, and the approved Draft 9 mark and lowercase `def9.` wordmark in `packages/ui/assets/source/`. Use the artwork; never redraw it from memory.
- **Avoid:** shipping containers, rockets and anything corporate.

## Evidence on Hand

- A working sample app (`apps/sample`) with a feedback module, plans to subscribe to, seed data, admin screens and a Scalar API reference.
- Two smaller samples that start from an empty database, one single-tenant (`apps/sample-single-tenant`) and one multi-tenant (`apps/sample-multi-tenant`).
- A Next.js sample (`apps/sample-nextjs`) with its own pages, on the unreleased `@def9/nextjs`.
- A React web sample (`apps/web`) that uses the API through `@def9/client`.
- A documentation site (`apps/docs`) whose code runs in the checks. It's live at [def9.dev](https://def9.dev). Its counts of operations and permissions come from the contracts, so quote those instead of writing your own.
- A v0.1 progress log: [docs/milestones/v0.1.md](docs/milestones/v0.1.md).
- Logo, mark and loader artwork in `packages/ui/assets/source/`.
- **None yet:** users, testimonials, download counts, benchmarks, case studies, press or pricing. Don't fabricate any of them. Def9 is open source and has no paid tier.

## Product Principles

1. **Define once, derive everything.** Derive routes, validation, typed clients and API documentation from the contract. Use that contract for generated admin screens. The UI shows what the contract says and never invents what it doesn't.
2. **Explicit over magic.** If something happens, it's written down where people and agents can see it. Interfaces say what they did and why something failed.
3. **Respect the solo developer's time.** Dense, predictable and keyboard-friendly beats guided and decorative. They operate their own app between other work.
4. **Predictable for people and agents.** One pattern everywhere, one word per concept, structured errors.
5. **Small core, say no.** Don't add features, surfaces or claims a real module doesn't need.

## Accessibility & Inclusion

Target WCAG 2.2 AA on every interface: keyboard access, visible focus, never color alone for status, respect reduced motion, reflow at 320 CSS pixels and at 200% zoom. Details are in DESIGN.md §15.
