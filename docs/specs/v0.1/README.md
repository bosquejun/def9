# Def9 developer preview

Solo TypeScript developers should be able to add a feature to an existing app or start a new one, then build a module using only the documentation. Support Node 24+, Fastify, SQLite and one server process. Keep the core transport independent. Use MIT for the public distribution.

## Acceptance gates

1. **Isolation.** Exercise two organizations with one signed-in browser. Switching during a request, a refetch or pagination must keep each result in its own cache. A new signup cannot inherit existing single-tenant data by creating an organization. Sign-out clears private state.
2. **Distribution.** Install published-equivalent artifacts outside the monorepo with npm and no Bun runtime. Verify create, init, add, develop, migrate, build, check and machine-readable describe. Repeat initialization without overwriting app edits.
3. **Operation.** Install auth, optional organizations and admin. Check permitted and refused navigation and writes. Generate basic CRUD only for opted-in resources and respect custom screens. Run a headless build without React.
4. **Authoring.** Follow the feedback example to add a different feature with a contract, migration, service, handler, typed client and optional admin page. Verify a clean install and an upgrade with retained rows.
5. **Validation.** Run Node and Bun CI and record independent onboarding results. Recruit ten developers before expanding infrastructure. Record time to first feature, where help was needed and repeat usage. Require a documented backup and restore exercise before recommending real data.

See the [decision map](../../../.scratch/preview/map.md) for the release boundaries. [Billing](../../def9/billing.md) and [Postgres](../postgres.md) came afterwards. Other databases, alternate hosts, eject, diff and MCP are deferred. Track implementation in [the milestone log](../../milestones/v0.1.md).

## Implementation specifications

1. [Tenant and account isolation](01-stabilization.md)
2. [Package distribution](02-distribution.md)
3. [CLI onboarding](03-cli.md)
4. [Permission-aware admin and resource screens](04-admin.md)
5. [Feedback as the example module](05-feedback.md)
6. [Reference application](06-demo.md)
7. [Independent module authoring](07-documentation.md)
8. [Preview release decision](08-release.md)
