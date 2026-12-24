---
"@def9/plan-limits": patch
"@def9/cli": patch
---

Hold a plan's member limit with `@def9/plan-limits`, the first extension you can install. It refuses new invites to an organization once its members and open invites fill its billing plan.

Install it with `npx def9 add plan-limits`, and give every plan a `members` limit. You can use another name for the limit and write your own message. See [Plan limits](https://def9.dev/docs/plan-limits).
