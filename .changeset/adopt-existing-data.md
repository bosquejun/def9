---
"@def9/organizations": minor
"@def9/admin": minor
"@def9/admin-kit": minor
"@def9/core": minor
"@def9/billing": patch
---

**A new app no longer lists a "Default organization".** The admin now shows data from before your app had organizations as **Existing data**, and only when there is some. Open it or adopt it from **All organizations**, without calling the API. Until someone adopts it, it can't be removed and nobody can be invited to it, because either could leave that data out of reach. Both answer `NOT_ADOPTED`, and `getExistingData` says whether data is waiting. `browseOrganizations` leaves it out until then.

**The organization switcher says Platform where it said Whole app**, and the two are now apart: while an organization is open, the sidebar and search show only that organization's screens. Users, Roles, API keys, Billing and Usage data are on the platform. Old links to them inside an organization offer to open them there.

If your own module has a `staffOnly` nav item, widget or search entry that doesn't run in a tenant, it's hidden inside an organization too. Set `inTenant: "optional"` to keep it there.

Organizations adds a migration that renames the unadopted organization, which runs when the app starts. An app that owns its tables (`migrations: "app"`) can set the name of the organization with the ID `default` to `Existing data`, if it has no members.

Handlers get `tenantHasData(tenant)`, which says whether any installed module keeps data in a tenant.
