---
"@def9/organizations": minor
"@def9/auth": minor
"@def9/admin": minor
"@def9/admin-kit": minor
"@def9/core": patch
---

A new organization can have a logo and a web address of its own, not only a name. `createOrganization` takes a `slug` and a `logo`, and returns `SLUG_TAKEN` with a free one when someone has it. In the admin, people pick both when they create an organization, and change its name and logo later under **General**.

**In the admin, an organization's pages now show its name and logo in place of your app's.** That covers the sign-in page at its address, the page an invite link opens, and everything inside it, including the browser tab. Your colors stay. Anyone who knows an organization's web address can see its name and logo without signing in, through the new public `getOrganizationBrand`. If that's too much for your app, refuse that operation with an extension. See [Show its name and logo](https://def9.dev/docs/organizations#show-its-name-and-logo).

You can also create an organization for someone else, in the admin under **All organizations** or with `createOrganizationForOwner`. You get a link that makes one person its first owner. This takes the new permission `organizations:organizations.create`, which `system_admin` has. **With `allowCreate: false`, whoever holds it can now create organizations.** Before, nobody could.

**`renameOrganization` is now `updateOrganization`**, and takes a `name`, a `logo` or both. Its route is still `PATCH /organizations/current`.

Organizations adds two migrations, which run when the app starts. **If your app owns its tables** (`migrations: "app"`), write one of your own. Add a nullable `logo` text column to `organizations__organizations`, and set `searchText` to null there, because search now finds slugs too. Add a `firstOwner` integer column to `organizations__invites`, not null and 0 by default.

- In an app with organizations, people can create an account on the admin's sign-in page. To turn that off, set `auth({ signUp: false })`. An organization's own address never offers it.
- The organization switcher took the logo's place at the top of the admin's sidebar. Your logo shows there while no organization is open.
- One person can create 20 organizations an hour. To change that, set `"organizations.createOrganization"` under `security.rateLimit.operations`.
- An invite's link says which organization it's for, also before someone signs in. A page of your own can do the same with `previewInvite`.
- `getOrganizationRules` and auth's `getSignUp` tell a page whether to offer creating an organization or an account.
- A module that supplies tenants can set `tenants.brand` in `defineAdmin()` to find the name and logo a page shows, and `tenants.welcome` for what to say below the sign-in screen's heading. `useTenant().brand` has the result, and `TenantAvatar` in the admin kit draws it. A sign-in screen of your own gets `offerSignUp` and `children`.
