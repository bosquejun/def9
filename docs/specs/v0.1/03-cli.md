# CLI onboarding

A developer or coding agent must be able to start a project and discover operations without running the server.

## Dependencies

The distribution gate for real installation tests. Local command tests run independently.

## Acceptance criteria

- Create a fresh directory or initialize an existing ES module app. Never overwrite an existing directory through create.
- Register official module calls exactly once. Preserve aliases, options, comments and existing scripts. Reject unsupported configs before editing them.
- Compile fresh source for check and describe. Validate declared modules. Emit only the versioned operation inventory to stdout for describe, excluding provider options and environment values.
- Exercise npm creation and development reload outside the monorepo. Record failures and exit codes.

## Outside this specification

Source ejection, diff, marketplace search and runtime MCP.

## Verification

```sh
bun run --filter @def9/cli test
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
