# Reference application

A new developer needs a short walkthrough that demonstrates feature composition with real persisted data.

## Dependencies

Working auth, organizations, the feedback example and admin.

## Acceptance criteria

- Complete first-admin setup, create two organizations, add different feedback to both and reopen them after a restart.
- Join a second account through an invitation. Compare membership, management actions and feedback visibility before and after revocation.
- Record a browser walkthrough and the exact package versions. Verify a mobile layout and an expired session.
- Keep the demo local until the supported deployment and recovery paths are documented.

## Outside this specification

Public hosting, payment collection and sending invitations to external testers.

## Verification

```sh
bun run start:api
# In a separate terminal
bun run dev --filter=@def9/web
```

Record results and remaining manual checks in the [milestone tracker](../../milestones/v0.1.md).
