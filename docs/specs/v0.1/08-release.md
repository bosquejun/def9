# Preview release decision

An adopter needs explicit operating limits and evidence that the release can be installed, upgraded and recovered.

## Dependencies

All earlier gates. The [supported deployment](../../../.scratch/preview/issues/02-deployment.md) is decided.

## Acceptance criteria

- Record Node 24 and 26 and Bun CI results at the release commit. Include the HTTP security tests. Infrastructure failures stay open.
- Demonstrate one persistent SQLite instance behind HTTPS. Back up a populated database, restore into a fresh location and verify membership and feedback.
- Document recovery, migration and shutdown behavior, unsupported scale and remaining limitations. State that the preview has no email and that an admin starts password resets.
- Collect independent onboarding evidence and invite ten developers before expanding infrastructure. Separate measured adoption from targets.

## Outside this specification

A production readiness guarantee or automatic publication.

## Verification

```sh
bun run lint
bun run typecheck
bun run test
bun run test:bun
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
