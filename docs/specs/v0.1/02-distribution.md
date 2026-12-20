# Package distribution

An independent developer must be able to consume the same files as a workspace developer using npm and Node alone.

## Dependencies

Built workspaces and the MIT license.

## Acceptance criteria

- Inspect packed manifests for unresolved workspace versions, missing exports, missing types and browser imports that load server code.
- Install from a temporary registry into a clean directory outside the repository. Run a headless build without UI peers and a second build with admin.
- Add an organization module to an existing app, migrate twice and check drift. Preserve the existing configuration and database.
- Record package versions and the actual installation log. The offline archive check covers layout only.

## Outside this specification

Public publishing, purchasing a domain or creating registry accounts.

## Verification

```sh
bun run build
node scripts/check-preview-packages.mjs
# With a seeded local registry running on this port
node scripts/check-npm-install.mjs http://127.0.0.1:4873/
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
