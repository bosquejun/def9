# Roadmap

v0.1 ships the module system, an admin and three modules. It's done when someone else builds a module from the docs alone. Aim for 10 to 12 weeks of side-project time.

## Step 0: claim the name

- [ ] Register `def9.dev`, which was available on 12 Dec 2026. `def9.com` is taken.
- [ ] Create the `@def9` npm organization and publish a placeholder `def9` package (0.0.0 with a README). `def9` and `create-def9` were both free on 12 Dec 2026.
- [x] Create the GitHub organization: [def9dev](https://github.com/def9dev).
- [ ] Claim `def9dev` on X and Bluesky, to match the GitHub organization.
- [ ] Pick a license (MIT or Apache-2.0).

## v0.1

1. **Core:** `define*` API, contract with `resource()`, models, services, handlers, `use()`, the request pipeline, the auth provider interface, startup checks
2. **Data layer:** SQLite and Postgres adapters, codecs, type mapping, the migration engine, `def9 migrate new`
3. **Composition:** `ctx.api()` and `app.api()`, actors, the session effect
4. **Server adapters:** Fetch and Fastify, plus Bun
5. **Client:** plain TypeScript client, TanStack Query options, forms and sessions
6. **`@def9/admin` module:** module screens in one React app, and CRUD screens generated from resources. See [admin.md](admin.md).
7. **Modules:** `auth` first: local strategy, no email, headless. See [auth.md](auth.md).
8. **Agents:** contract `description` and `agent` fields, plus a basic MCP adapter
9. **CLI:** `npm create def9`, `def9 add`, `def9 eject`, `def9 diff`, `def9 describe`, `def9 check`, `def9 migrate`
10. **Monorepo:** Bun for installs and scripts, Vitest on Node and Bun in CI

## Later

- **With email, once a provider is chosen:** auth's `sendEmail` extension point, an email module (Resend), email verification and self-service password reset.

- **Right after v0.1, with billing:** links, `link.bind()` with `onMissing`, link widgets in admin, and the link startup checks. Billing's `resolveCustomer` is their first real use.

- Auth strategies: generic OIDC (Auth0, Okta, Keycloak, Cognito), a Clerk preset, Auth.js once a Next.js integration exists
- `@def9/docs` preset: `DocsLayout`, MDX content models, search. This tests whether the core is really generic.
- Express and Next.js server adapters, and a Next.js client integration
- Cascading deletes across links, built on events, chained extension points, workflows (only if a module needs them), a role management UI, multi-tenancy (`ctx.tenant` is reserved now)

### Modules after v0.1

These are the modules a SaaS app expects. Each row names what it needs first.

Email waits until we choose a provider. Until then, the work below avoids it: invites are links an admin copies and shares, and password resets stay admin-initiated.

**What every SaaS needs on day one**

| Module | What it covers | Needs first |
| --- | --- | --- |
| `auth`, next stage | Listing and revoking your own sessions has shipped, with an admin screen. Next: TOTP two-factor with recovery codes, OAuth sign-in (Google, GitHub), passkeys | Nothing new. The `identities` table already allows delegated strategies. |
| `organizations` | Organizations, members holding an auth role in each, single-use invite links, and tenants in the core (`tenant` on operations and models, the `Def9-Tenant` header) have shipped. See [organizations.md](organizations.md). Next: admin screens and an organization switcher, jobs that run in a tenant, personal organizations | Done: `ctx.tenant` and grants scoped to an org. |
| `billing` | Stripe checkout and customer portal, subscriptions, plans, webhooks that are safe to receive twice | Links and `resolveCustomer`. The customer is usually an org. |
| `jobs` | Shipped in the core as `defineJob`, with memory and SQLite stores. See [jobs.md](jobs.md). A module may later add admin screens for failed jobs. | Nothing |

**What makes an app production-ready**

| Module | What it covers | Needs first |
| --- | --- | --- |
| `audit-log` | Who did what to which resource, and when, recorded from the operation runner, with an admin screen | Events |
| `webhooks` | Outgoing events: endpoints customers subscribe, HMAC signatures, retries with backoff, a log of each delivery, replay from the admin | `jobs` and events |
| `notifications` | In-app notifications first, with a preference for each user and channel. Email and push come later. | Events |
| `storage` | Uploads to local disk, S3 or R2, signed URLs, checks on size and type, files linked to the records that own them | Links |
| `entitlements` | Plan limits, usage metering and feature flags for each org | `billing` and `organizations` |

**What sets Def9 apart**

| Module | What it covers | Needs first |
| --- | --- | --- |
| `assistant` | Module operations exposed as MCP tools with the same permissions, and an assistant that uses them | The MCP adapter |
| `waitlist`, `changelog` | Small modules for launch, which also test whether the docs are enough to build a module | Nothing new |
| `privacy` | A person can export their data or delete their account, and each module adds what it holds | Extension points, and events for cascading deletes |
| `analytics` | Product events and admin widgets, or an adapter for a hosted service | Events |

**Once there is an email provider**

| Module | What it covers | Needs first |
| --- | --- | --- |
| `email` | A transport contract with provider and console adapters, templates and a log of what was sent | Extension points, `bind()` and a chosen provider |
| `auth`, email features | Email verification, self-service password reset, magic links | `email` |
| Email delivery elsewhere | Org invites and notifications sent by email | `email` |

**Order:** core primitives (extension points, `bind()`, `defineJob` and events, which have all shipped), then auth's next stage, then `organizations`, then `billing` and `entitlements`, then `audit-log`, `webhooks` and `notifications`, then `storage`, `assistant` and the small modules. `email` and its features fit in whenever a provider is chosen.

**Sample app:** make it multi-tenant to exercise most of these: feedback boards that belong to an org, members who join through invite links, a paid plan that lifts a limit, and an audit log of moderation.

## How to validate it

Build a real side project on it in a weekend. That becomes the launch demo.

## Open

- **Admin in v0.1:** the admin module works. Whether generated screens and auth's own screens must be in v0.1 is still open.


v0.1 is large for 10 to 12 side-project weeks, especially with an in-house contract layer and migration engine. Candidates to move to v0.2: the Fastify adapter, generated CRUD screens and the MCP adapter.
