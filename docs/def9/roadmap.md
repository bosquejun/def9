# Roadmap

The [developer preview specification](../specs/v0.1/README.md) defines acceptance. Check [implementation evidence](../milestones/v0.1.md) before treating a design as available.

## Step 0: claim the name

- [x] Register [def9.dev](https://def9.dev), which serves the documentation. `def9.com` is taken.
- [x] Create the `@def9` npm organization. npm refuses the plain name `def9` as too similar to other packages, so the core is `@def9/core`.
- [x] Publish the code on GitHub: [bosquejun/def9](https://github.com/bosquejun/def9).
- [ ] Claim `def9dev` on X and Bluesky.
- [x] Adopt the [MIT license](../../LICENSE).

## v0.1

1. Preserve isolation across single-tenant upgrades, organization switches and account changes.
2. Prove a clean installation from packaged artifacts on Node 24+, both in an existing project and a new one.
3. Support Fastify, SQLite, [Postgres](data-layer.md#postgres), the typed client and optional React admin. Verify [permission-aware screens and opt-in resource CRUD](admin.md#generate-pages-for-a-resource) in a separate app.
4. Demonstrate auth, organizations and the feedback module, which belongs to the sample and is never published. Verify the authoring guide with independent developers.
5. Keep the current Node test runner and Bun compatibility checks. Verify GitHub CI and document deployment limits.

The [decision map](../../.scratch/preview/map.md) has every scope decision for the preview. It [supports one server](../../.scratch/preview/issues/02-deployment.md) with SQLite, HTTPS and daily backups for real data, and the [demo stays local](../../.scratch/preview/issues/03-demo.md). It [ships without email](../../.scratch/preview/issues/01-modules.md), so an admin starts password resets. [Postgres](../specs/postgres.md) came after it, also for one server. Email, shared counters, additional hosts, MCP, eject and diff are deferred.

## Later

- [Deferred tenant columns](../specs/deferred-tenancy.md). Add storage for tenant-owned rows when the app enables a tenant provider. Verify upgrades for both app and package migrations before changing the preview default.

- [Idempotent mutations](../specs/idempotency.md) have shipped. A caller that loses a response can send the same request again without running it twice.

- **With email, once a provider is chosen:** auth's `sendEmail` gap, an email module (Resend), email verification and self-service password reset.

- **Links:** `link.bind()` with `onMissing`, link widgets in admin, and the link startup checks. Billing shipped without them.

- More sign-in: generic OIDC (Auth0, Okta, Keycloak, Cognito) next to [Google and GitHub](auth.md#google-and-github), a preset for Better Auth next to [Clerk and `jwt()`](auth.md#clerk-and-other-services), Auth.js once a Next.js integration exists
- `@def9/docs` preset: `DocsLayout`, MDX content models, search. This tests whether the core is really generic.
- Express and Next.js server adapters, and a Next.js client integration
- Cascading deletes across links, built on events, gaps that several bindings fill in turn, workflows (only if a module needs them)

### Modules after v0.1

These are the modules a SaaS app expects. Each row names what it needs first.

Email waits until we choose a provider. Until then, the work below avoids it: invites are links an admin copies and shares, and password resets stay admin-initiated.

**What every SaaS needs on day one**

| Module             | What it covers                                                                                                                                                                                                                                                                                                                      | Needs first                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `auth`, next stage | Listing and revoking your own sessions has shipped, with an admin screen, and so has [sign-in with Google and GitHub](auth.md#google-and-github). Next: TOTP two-factor with recovery codes, passkeys                                                                                                                               | A second step between a right password and a session, in the API and on every sign-in screen. |
| `organizations`    | Organizations, members holding an auth role in each, single-use invite links, and tenants in the core (`tenant` on operations and models, the `Def9-Tenant` header) have shipped. See [organizations.md](organizations.md). Admin screens and switching are implemented. Later work includes tenant jobs and personal organizations | Done: `ctx.tenant` and grants scoped to an org.                                               |
| `billing`          | Plans, Stripe checkout and customer portal, subscriptions, invoices and admin screens have shipped. See [billing.md](billing.md). Next: prices per member and by usage, and hiding a plan                                                                                                                                           | Nothing                                                                                       |
| `jobs`             | Shipped in the core as `defineJob`, with memory, SQLite and Postgres stores. See [jobs.md](jobs.md). A module may later add admin screens for failed jobs.                                                                                                                                                                          | Nothing                                                                                       |

**What makes an app production-ready**

| Module          | What it covers                                                                                                                       | Needs first                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| `audit-log`     | Who did what to which resource, and when, recorded from the operation runner, with an admin screen                                   | Events                        |
| `webhooks`      | Outgoing events: endpoints customers subscribe, HMAC signatures, retries with backoff, a log of each delivery, replay from the admin | `jobs` and events             |
| `notifications` | In-app notifications first, with a preference for each user and channel. Email and push come later.                                  | Events                        |
| `storage`       | Uploads to local disk, S3 or R2, signed URLs, checks on size and type, files linked to the records that own them                     | Links                         |
| `entitlements`  | Usage metering and feature flags for each org. Billing already has plan limits.                                                      | `billing` and `organizations` |

**What sets Def9 apart**

| Module                  | What it covers                                                                                    | Needs first                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `assistant`             | Module operations exposed as MCP tools with the same permissions, and an assistant that uses them | The MCP adapter                                    |
| `waitlist`, `changelog` | Small modules for launch, which also test whether the docs are enough to build a module           | Nothing new                                        |
| `privacy`               | A person can export their data or delete their account, and each module adds what it holds        | Extension points, and events for cascading deletes |
| `analytics`             | Product events and admin widgets, or an adapter for a hosted service                              | Events                                             |

**Once there is an email provider**

| Module                   | What it covers                                                                                | Needs first                          |
| ------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------ |
| `email`                  | A transport contract with provider and console adapters, templates and a log of what was sent | Gaps, `bind()` and a chosen provider |
| `auth`, email features   | Email verification, self-service password reset, magic links                                  | `email`                              |
| Email delivery elsewhere | Org invites and notifications sent by email                                                   | `email`                              |

## How to validate it

Run a feedback board with two organizations. Add a second feature using the module guide, with [the test kit](../validation/README.md). Record setup time, assistance, failures and whether developers use Def9 again. Validate the preview before committing to the later catalog.
