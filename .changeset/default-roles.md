---
"@def9/core": minor
"@def9/auth": minor
"@def9/http": minor
---

Decide what everyone may do from the admin, with two new built-in roles. `authenticated` belongs to every signed-in person from the moment they sign up, and `public` to everyone, visitors included. Both start empty, so nothing opens until you add a permission to them.

- A module opens a permission to visitors with `visitors: true` in `definePermissions()`. The `public` role accepts only those, and `authUser` can then be `null` in the handler.
- `GET` and `PATCH /api/v1/users/me` let people read their own account and change their name, without a permission.
- `authenticated` now appears in the `roles` of the session, `authUser.roles` and a user's roles. Check any code that expects an account without roles to have an empty list.
- If your app has a role called `public` or `authenticated`, it keeps its name and what it grants, and the built-in one gets "(built in)" after its name.
- API keys don't get `authenticated`. An app with its own `hasPermission` or auth provider isn't affected by either role.
- The API reference marks operations that can be open to visitors.
