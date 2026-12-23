# Which entries the official modules bring

Type: grilling
Status: resolved
Blocked by: 04, 05

## Question

For auth, billing, organizations, feedback and the admin itself: which actions appear, and which records can be found, by which fields, showing what beside the name and needing which permission?

Watch for private data. Searching users by email shows who has an account, and invites and API keys hold sensitive details. Say which records stay out and why.

## Answer

Decided by Claude while implementing, on 23 December 2026, for the developer to change. Not discussed.

- Auth: user records, "New role" and "Sign out". API keys, invites and sessions stay out.
- Organizations: organization records for staff, and "New organization". Members have no page, so they stay out.
- Billing: customer records. `listCustomers` now matches part of a name or email.
- Feedback: feedback records.
- Admin: one "Toggle theme" action.
