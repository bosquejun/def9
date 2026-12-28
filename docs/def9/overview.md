# Overview

Def9 (pronounced "define") is a TypeScript framework for SaaS apps: install auth, teams, billing and an admin as modules instead of maintaining a boilerplate. Each module carries its own data models, services, API and optional React UI, all typed from one Zod contract. It takes the module architecture Medusa proved for commerce and makes it general-purpose.

**Tagline:** _Def9 once. Ship everywhere._

## At a glance

- **Audience:** solo and indie developers shipping side projects who want building blocks (auth, billing, admin, waitlist), not a starter kit they can't take apart.
- **First use case:** admin dashboards. Doc sites come second.
- **Pitch:** add a module and get its table, API, types and, if you want them, its admin screens, all from one Zod contract.
- **Headless-first:** every module works as an API on its own. UI is an option you turn on.
- **Stack:** a core built on the Web Fetch standard, Kysely for the database, Zod for schemas, React for optional UI.

## How a module fits together

```
contract.ts  schemas, config shape, operations, errors, gaps: the single source of truth
index.ts     default module definition: ID and contract
server/      models, services, handlers
client/      pages, nav, widgets (optional)
```

From the contract, the core derives HTTP routes, validation, a typed client, TanStack Query options and MCP tools. Nobody writes routes or URLs by hand.

## Modules stand alone

Billing doesn't know auth exists. When an app wants them connected, it fills billing's `resolveCustomer` gap. A module that does need another one, as an extension does, says so in its definition. See [composition.md](composition.md).

## Landscape

Several projects cover parts of this idea. None combines general-purpose standalone modules, a Zod contract as the source of truth, optional module UI, and a Fetch-based core that runs anywhere.

| Project                                         | What it shares                                                                 | Where it differs                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Medusa v2                                       | Modules with models, services, routes, jobs and admin extensions; module links | Commerce-only; file-based routes instead of a contract |
| Convex Components                               | Installable backend modules with isolated tables                               | Tied to the Convex platform; no module UI              |
| Better Auth plugins                             | Plugins bringing schema, endpoints and client together                         | Auth only                                              |
| Wasp                                            | Full-stack SaaS framework with end-to-end types                                | One central spec, not installable modules              |
| Payload, Vendure, Strapi, Directus              | Plugins that bundle server code and admin UI                                   | Each tied to its own CMS or commerce product           |
| Backstage                                       | Plugins with frontend and backend parts                                        | Developer portals only; Express-based                  |
| Nuxt layers                                     | Reusable full-stack slices                                                     | Vue and Nuxt only; no contract                         |
| tRPC, oRPC, ts-rest                             | A contract that produces typed clients                                         | No modules, models or UI                               |
| Refine, React Admin                             | Strong admin UIs                                                               | Frontend only                                          |
| shadcn registry                                 | Copy-the-source distribution                                                   | UI components only                                     |
| Starter kits (ShipFast, Open SaaS, supastarter) | Ship-fast positioning for indie developers                                     | Monolithic boilerplate, hard to take apart             |

**The gap:** building blocks you install one at a time, that own their whole slice from schema to agent tool, and that still work when installed alone.
