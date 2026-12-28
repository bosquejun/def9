---
"@def9/core": minor
"@def9/auth": minor
"@def9/organizations": minor
"@def9/admin": minor
"@def9/billing": minor
---

Give organization owners a role of their own. Owners used to hold `system_admin` inside their organization, so changing what admins may do changed it for every owner too. Now there's a built-in **Owner** role on the Roles screen, with every permission that counts inside an organization.

Existing owners and unused owner invites move to it by migration, and keep the access they have. If you run `def9 migrate` as a separate step, start the new version right after it, because owners have no access until then. If your code uses the ID `rol_system_admin-built-in` for owners, use `rol_tenant_owner-built-in`, or `ownerRoleId` from `getOrganizationRules`.

Organizations are now separate from the people who run the app. App-wide roles, `system_admin` included, count only outside organizations. The `organizations:organizations.enter` permission is gone. In its place, `organizations.read`, `organizations.update` and `organizations.remove` manage organizations from outside, under **All organizations** in the admin, without showing their members or data. `system_admin` gets them when the app starts, and roles of your own that had `enter` need them added. **To keep helping customers inside their organization, have them invite you.** Existing data that nobody has adopted yet can no longer be opened first.

Organizations can have API keys of their own. Created with an organization open, or with the `Def9-Tenant` header, a key works in that organization only, with the roles it was given. Owners can create them. **Keys you already have belong to the app and stop working inside organizations**, so create new ones there for integrations that send the header.

Organizations can also have roles of their own. Their owners create them on the Roles screen with the organization open, or with the `Def9-Tenant` header, and nobody outside can see, change or give them. A role there can only grant permissions its editor has in that organization. **Roles made outside organizations can no longer be held inside one.** A migration gives each organization its own copy of the roles its members and invites use, so they keep their access. From then on, changing the app's role leaves the copies as they are. If your code gives members a role by its ID, create that role in the organization first.

With `signUp: false`, an invite now lets a new person create one account, with a password or with Google or GitHub. Before, a new owner without an account couldn't get in. On a page of your own, pass the token as `invite` to `signUp` or `finishProviderSignIn`. A tenant provider of your own supports this with `isInviteOpen`.

A migration makes the roles tables again, so back up the database before you upgrade.

`resource()` takes `tenant`, as contracts and operations do. A policy's functions get `tenant` and `canGrantRoles`. A tenant provider can name roles that any tenant may hold in `sharedRoles`.

A first owner's invite that expired can be replaced with `createOwnerInvite`.

If you wrote your own auth provider or `hasPermission`, count only `scope.roles` when it gets a `scope`.

Give a permission that reaches beyond one organization `scope: "app"` in `definePermissions()`, and a role held inside an organization never grants it. The default, `scope: "tenant"`, works as before. Check your own permissions, because owners get every one without `scope: "app"`.
