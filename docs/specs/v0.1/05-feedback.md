# Reusable feedback feature

A developer should be able to install feedback in another app without copying application-specific server code.

## Dependencies

Distribution, CLI and tenant isolation.

## Acceptance criteria

- Move the reference feature behind a package contract entry and lazy server, migration and optional admin loaders. Preserve existing sample table history and IDs.
- Verify list, detail and creation in a clean single-tenant app and after adding organizations. Check that a foreign record ID is unavailable.
- Run the same module in a headless app. Confirm the client bundle excludes the server, SQLite and admin code.
- Check an upgrade of the existing app against a copy of seeded data before changing migration ownership.

## Outside this specification

A public feedback SaaS launch or an automatic commitment to support feedback as a flagship product.

## Verification

```sh
bun run --filter @def9/sample test
bun run --filter @def9/client-tests test
bun run check:packages
# With a local registry serving the packed preview dependencies
node scripts/check-npm-install.mjs http://127.0.0.1:39861/
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
