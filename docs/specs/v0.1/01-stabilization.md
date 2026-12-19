# Tenant and account isolation

An operator upgrading a single-tenant app must retain prior data without exposing it to the next signup. A member switching boards must always see the selected board.

## Dependencies

Existing organizations provider, permission grants and the sample migrations.

## Acceptance criteria

- Reserve the default tenant for explicit adoption. Require a global grant and a human account. A second attempt must leave the original membership untouched.
- Use one tenant selection for a query key and every execution of its options, including pagination, invalidation and retries. Recreate options on a switch.
- Test a database upgrade with prior records, an unrelated developer creating two boards and an authorized owner recovering the prior board.
- Verify switching during a pending read and signing out in a browser. Record the selected organization and visible rows after each action.

## Outside this specification

Changing existing membership assignments or adding another tenancy provider.

## Verification

```sh
bun run --filter @def9/sample test
bun run --filter @def9/organizations test
node --test tests/client/tests/tenant-cache.test.ts
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
