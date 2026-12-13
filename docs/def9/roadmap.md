# Roadmap

v0.1 ships the module system, an admin preset and three modules. It's done when someone else builds a module from the docs alone. Aim for 10 to 12 weeks of side-project time.

## Step 0: claim the name

- [ ] Register `def9.dev`, which was available on 12 Dec 2026. `def9.com` is taken.
- [ ] Create the `@def9` npm organization and publish a placeholder `def9` package (0.0.0 with a README). `def9` and `create-def9` were both free on 12 Dec 2026.
- [x] Create the GitHub organization: [def9dev](https://github.com/def9dev).
- [ ] Claim `def9dev` on X and Bluesky, to match the GitHub organization.
- [ ] Pick a license (MIT or Apache-2.0).

## v0.1

1. **Core:** `define*` API, contract with `resource()`, models, services, handlers, `use()`, the request pipeline, the auth provider interface, startup checks
2. **Data layer:** SQLite and Postgres adapters, codecs, type mapping, the migration engine with snapshots, `def9 migrate new`
3. **Composition:** `ctx.api()` and `app.api()`, actors, the session effect
4. **Server adapters:** Fetch and Fastify, plus Bun
5. **Client:** plain TypeScript client, React hooks, layouts, slots and widgets, a Vite plus TanStack Router integration, headless builds
6. **`@def9/admin` preset:** `DashboardLayout` and CRUD screens generated from resources
7. **Modules:** `auth` first: local strategy, no email, headless. See [auth.md](auth.md).
8. **Agents:** contract `description` and `agent` fields, plus a basic MCP adapter
9. **CLI:** `npm create def9`, `def9 add`, `def9 eject`, `def9 diff`, `def9 describe`, `def9 check`, `def9 migrate`
10. **Monorepo:** Bun for installs and scripts, Vitest on Node and Bun in CI

## Later

- **Day 1, with email:** extension points and config `bind()`, auth's `sendEmail`, an email module (Resend), email verification and self-service password reset.

- **Right after v0.1, with billing:** links, `link.bind()` with `onMissing`, link widgets in admin, and the link startup checks. Billing's `resolveCustomer` is their first real use.

- Auth strategies: generic OIDC (Auth0, Okta, Keycloak, Cognito), a Clerk preset, Auth.js once a Next.js integration exists
- `@def9/docs` preset: `DocsLayout`, MDX content models, search. This tests whether the core is really generic.
- More modules: `billing`, `waitlist`, `feedback`, `changelog`, `assistant`
- Express and Next.js server adapters, and a Next.js client integration
- `defineJob`, cross-module events (which also enable cascading deletes across links), chained extension points, workflows (only if a module needs them), a role management UI, multi-tenancy (`ctx.tenant` is reserved now)

## How to validate it

Build a real side project on it in a weekend. That becomes the launch demo.

## Open

- **UI in v0.1:** auth ships headless. Whether the client layer and the `@def9/admin` preset stay in v0.1, or the whole release goes headless, is still open.


v0.1 is large for 10 to 12 side-project weeks, especially with an in-house contract layer and migration engine. Candidates to move to v0.2: the Fastify adapter, generated CRUD screens and the MCP adapter.
