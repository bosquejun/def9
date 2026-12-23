# How other admin panels let a package add to someone else's pages

Type: research
Status: resolved

## Question

How do admin products let a package add to a page it doesn't own? Cover Medusa, Vendure, Strapi, Payload, Directus, Backstage, Grafana and Shopify where they have public docs or source.

For each, record:

- which places exist, such as panels, tabs, buttons, table columns, form fields and whole pages, and how they're named
- what the added component receives, such as the record or its ID, and whether that is typed
- who opens a place, and whether generated pages have some without anyone asking
- how several additions to one place are ordered or limited, and how an app moves or hides one
- how permissions hide an addition, and what happens when one is slow or fails
- what breaks when the page changes, and what the maintainers later changed or regretted

## Answer

In most of these products, whoever owns a page opens named places on it, and a package says which one it fills. Vendure and Payload let a package attach to parts of a page or rewrite the config instead. In Vendure, such an addition vanishes without a word when that part goes away.

- **Generated pages:** Strapi, Vendure, Payload and Backstage have the same places on every record's page, without an author asking for them.
- **Order:** following the install order caused trouble in Medusa, Strapi and Payload. Only Backstage lets an app turn off, move and reorder additions by ID in its config.
- **Failures:** Backstage, Directus and Grafana keep a failure inside the addition. In Medusa, one broken widget replaces the whole page.
- **Buttons and menu items** last longer as data that the page draws than as components. Backstage changed to that in July 2026. They still need their own error handling, which Backstage and Grafana have.
- **Plan limits:** in Strapi, a plugin returns a reason, the page shows it, and the API refuses with the same text. Vendure built menu items for locked paid features and removed them the day before release.
- **User profiles:** Strapi, Vendure and Directus put extra fields on the generated form. In Strapi, users who sign up through single sign-on or an accepted invite skip those steps.

What this means for Def9, still to be decided:

- Widgets already have their own loading state, permission and way to fail without taking the page along. The `details` part of a generated page has none of these, so if it fails, the whole page does.
- Widgets have no ID and follow the install order, so an app can't move one or turn it off.
- The users page is generated, but the invites page is written by hand. Places that come only with generated pages wouldn't reach it.
- The generated form handles only text, numbers and choices, and the admin loads images only from the app itself, so a profile photo needs more than a new field.

This comes from reading docs and source, and nothing was run. Shopify's admin is closed, so what it does when an addition fails isn't known.

The findings also list options for each test case. Full findings and sources: [How other admin panels let a package add to someone else's pages](https://github.com/bosquejun/def9/blob/research/extensions-admin-patterns/.scratch/extensions/research/02-admin-patterns.md).
