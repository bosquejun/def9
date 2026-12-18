# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: solo and indie developers shipping side projects.** They know TypeScript and want building blocks (auth, billing, admin, waitlist) they can install one at a time, instead of a starter kit they can't take apart. They come to Def9 through the README, the docs, the CLI and their editor, often with a coding agent working beside them.

**The same developer, running their app.** The person who works in the generated admin (`@def9/admin`) is the developer themself: moderating feedback, managing users, roles and password resets. They are technical, work alone and have little time. Design the admin for them, not for non-technical operators or clients.

**Coding agents** are a first-class reader of the CLI output, errors, `AGENTS.md` and `llms.txt`. Predictable patterns and structured messages are part of the product.

## Product Purpose

Def9 (pronounced "define") is an open-source TypeScript framework of installable full-stack features. Each module ships its own database models, services, API, AI-agent tools and optional React UI, all typed from one Zod contract. A developer adds what they need with `npx def9 add`, changes what they want, and spends their time shipping instead of wiring.

v0.1 succeeds when someone who has never worked on Def9 can build and run a module from the docs alone. The first use case is admin dashboards; doc sites come second.

## Positioning

**Building blocks you install one at a time, that own their whole slice from schema to agent tool, and still work when installed alone.**

- Medusa has the module architecture but is commerce-only.
- tRPC, oRPC and ts-rest have contracts but no modules, models or UI.
- ShipFast-style starter kits share the indie positioning but are monolithic boilerplate.
- Payload, Strapi and Directus bundle server code with admin UI, but each is tied to its own CMS or commerce product.

Def9 combines general-purpose standalone modules, a Zod contract as the single source of truth, optional module UI and a Fetch-based core. Full landscape: [docs/def9/overview.md](docs/def9/overview.md).

## Operating Context

- **Developing:** `def9.config.ts` selects the framework, database and modules. The CLI (`def9 init`, `add`, `eject`, `diff`, `describe`, `check`, `migrate`, `build`, `develop`) is the main way in. Developers often work with a coding agent that reads `describe` output and runs `tsc` and `def9 check` after each edit.
- **Running:** a Def9 app serves its REST API under `/api/v1`, an optional Scalar API reference, and the admin at `/admin`. The admin is one React app built from the screens each installed module brings. Auth supplies sign-in, and the first admin is created with a one-time token the API logs.
- **Evaluating:** a developer reads the README, the docs and the sample app (`apps/sample`, a feedback module), and may build a weekend side project on it. That project is planned as the launch demo.

## Capabilities and Constraints

- **Headless-first:** the API, typed client and agent tools are the module. UI can be turned off per module or per app, and a headless build ships no React.
- **Modules stand alone:** they never import each other. The app connects them with links and bindings.
- **Secure by default:** every operation declares `auth` and an `output` schema. Rate limits are on by default.
- **Portable:** the core speaks the Web Fetch standard and runs on Node, Bun and Deno. SQLite only for now. Fastify is the first host.
- **Own your code:** install a module as a package, or eject it into `modules/` to change anything.
- **Client is framework-neutral:** `@def9/client` plus TanStack Query options. The admin is React-only.
- **One word per concept:** docs, code, CLI output and errors share the terms in [docs/def9/lexicon.md](docs/def9/lexicon.md) (module, contract, operation, resource, permission, grant, role, page, slot, widget).
- **Not yet decided or done:** the packages aren't on npm, `def9.dev` isn't registered, and the license (MIT or Apache-2.0) is open. Whether generated CRUD screens and auth's own screens ship in v0.1 is open too. Billing, links, email and docs presets come after v0.1.

## Brand Commitments

- **Name:** "Def9" in prose, `def9` in code, packages and commands. Pronounced "define".
- **Tagline:** *Def9 once. Ship everywhere.*
- **Personality:** confident, built for developers, a tool rather than a corporation.
- **Voice by surface:** product UI, CLI output and error messages are plain and exact. Marketing (landing page, README hero, social) may be confident and playful. Approved copy is in [docs/def9/brand.md](docs/def9/brand.md).
- **Assets:** the approved Draft 9 mark and lowercase `def9.` wordmark in `packages/ui/assets/source/`. Use the artwork; never redraw it from memory.
- **Avoid:** shipping containers, rockets and anything corporate.

## Evidence on Hand

- A working sample app (`apps/sample`) with a feedback module, seed data, admin screens and a Scalar API reference.
- A React web sample (`apps/web`) that uses the API through `@def9/client`.
- A verified v0.1 progress log: [docs/milestones/v0.1.md](docs/milestones/v0.1.md).
- Logo, mark and loader artwork in `packages/ui/assets/source/`.
- **None yet:** users, testimonials, download counts, benchmarks, case studies, press or pricing. Don't fabricate any of them. Def9 is open source and has no paid tier.

## Product Principles

1. **Define once, derive everything.** Routes, validation, clients, agent tools, docs and admin screens come from the contract. The UI shows what the contract says and never invents what it doesn't.
2. **Explicit over magic.** If something happens, it's written down where people and agents can see it. Interfaces say what they did and why something failed.
3. **Respect the solo developer's time.** Dense, predictable and keyboard-friendly beats guided and decorative. They operate their own app between other work.
4. **Predictable for people and agents.** One pattern everywhere, one word per concept, structured errors.
5. **Small core, say no.** Don't add features, surfaces or claims a real module doesn't need.

## Accessibility & Inclusion

Target WCAG 2.2 AA on every interface: keyboard access, visible focus, never color alone for status, respect reduced motion, reflow at 320 CSS pixels and at 200% zoom. Details are in DESIGN.md §15.
