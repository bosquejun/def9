# Permission-aware admin and resource screens

Operators need to see which actions they can take in the active organization.

## Dependencies

Tenant isolation and permission declarations by value.

## Acceptance criteria

- Separate global grants from tenant grants. Hide ungranted navigation, page actions and widgets. Recheck after session and role changes.
- Attempt a direct URL and an API call as a denied actor. Server authorization remains mandatory when navigation is hidden.
- Generate opt-in lists, details and create, update and remove forms for supported resource fields. Use contract validation and cursor pagination. Prefer registered custom screens.
- Verify the roles screen and finish essential user and API key management. Check keyboard use, narrow layouts and reduced motion against DESIGN.md.

## Outside this specification

A visual page builder or additional frontend frameworks.

## Verification

```sh
bun run --filter @def9/admin test
bun run --filter @def9/security-tests test
bun run lint
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
