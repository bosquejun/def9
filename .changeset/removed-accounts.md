---
"@def9/core": minor
"@def9/auth": minor
"@def9/organizations": minor
---

Removing an account now ends its organization memberships. Before, the person stayed in the members list and still counted as an owner. An organization's only owner can't be removed until someone else is an owner too: `users.remove` answers `IN_USE` and names the organization. People whose accounts were removed earlier may still be listed, and an owner can remove them under **Members**.

Invites made by a removed account stop working. Before, they still let people join, and create an account while sign-up was off.

When you remove a member, the admin names the API keys they made there, since those keep working.

Inviting someone or changing their role with an ID that no role could have is refused instead of failing with a server error.

A tenant provider of your own can end memberships with `leaveTenants`, and an auth provider can say with `accountExists` whether an account is still there. Both are optional.
