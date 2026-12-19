# Add tenant columns on demand

Design decision accepted. Runtime changes are deferred beyond the developer preview. See [current behavior](../def9/organizations.md#when-the-column-is-created).

An author marks a model with `tenant: true` to declare that each row belongs to one tenant when the app supports multiple tenants. Installing a tenant provider such as `organizations()` activates this behavior. The app needs no second flag. Keep operation scope explicit so a module can serve both global and tenant operations.

| App state | Expected behavior |
| --- | --- |
| Fresh single-tenant app | Omit the column, its index and tenant predicates. Tenant-aware operations continue to work without a tenant header. |
| Fresh app with organizations | Create the column and index for every opted-in model. Global tables stay unchanged. |
| Existing single-tenant app adding organizations | Plan an additive migration for each missing column and index. Keep prior rows under the reserved default ID until explicit adoption. |
| Existing preview database with the column | Preserve every ID and applied migration. Avoid duplicate columns and indexes. Retain default scoping for legacy single-tenant storage. |
| Provider removed after activation | Refuse unscoped access. Restoring the provider must reopen the same data. Consolidating tenants requires a separate, deliberate migration. |

## Migration rules

- Use the same resolved schema for runtime model access, migration generation and drift checks. Resolve it per app so two apps can install the same module with different providers.
- Keep published migrations immutable. Plan application-owned changes after the relevant module migrations, including for installed packages with their own migration histories. Replaying the same migration history must reproduce the same schema regardless of the current provider.
- Check for pending changes before serving requests. Respect the configured migration policy. Record activation durably so removing the provider cannot silently expose data.
- Preserve global constraints. Review which unique keys should become tenant-specific and validate relationships between tenant-owned rows. Stop with an actionable explanation when ownership or constraints are ambiguous.

## Evidence required before switching the default

1. Run the same feedback module in two apps and inspect their physical schemas. Test list, create, update and delete on a representative writable resource in both modes.
2. Upgrade populated SQLite databases from both the original schema and the preview schema. Repeat the upgrade and verify IDs, timestamps, index definitions and migration history. The [sample tests](../../apps/sample/tests/feedback.test.ts) cover the hand-written migration and explicit adoption today.
3. Repeat with a packaged module and a newly installed module in an already multi-tenant app. Check direct-ID reads, writes, pagination, unique keys and related records across two organizations.
4. Interrupt an upgrade, restart with changes pending and try removing the provider after activation. Verify that no request can access another tenant's rows.
