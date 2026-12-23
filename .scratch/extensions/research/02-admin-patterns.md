# How other admin panels let a package add to someone else's pages

Checked on 23 December 2026 against each product's current release. My own conclusions are marked **Inference**. Everything else links to its source.

## Answer

In Medusa, Strapi, Grafana, Shopify and Backstage, the page's owner opens named places, and a package names the one it fills. In Vendure and Payload nobody opens anything: a package ties itself to parts of the page, or rewrites the config. Directus has no places on its pages, only inputs and cells for fields.

**Inference:** five things work best.

- Every generated page has the same few places without anyone asking.
- A place passes a typed record ID.
- Buttons and menu items are data that the page draws. Only panels are components.
- Each addition has its own loading state, error message and permission.
- The app can turn off, move or reorder an addition by its ID. Only Backstage does all three in config.

**Inference:** the common regrets are order that follows install order, places opened one request at a time, additions that vanish silently, and one broken addition that replaces the page.

**Inference:** for our test cases, the closest matches are a card or tab on every record (Backstage), a reason that the page shows and the API returns (Strapi), and extra fields on a generated form (Strapi, Vendure, Directus).

## Comparison

The sources are in each product's section.

| Product | Who opens a place | On generated pages | On a record's page | In forms and tables |
| --- | --- | --- | --- | --- |
| Medusa | Medusa, or a plugin on its own pages | I found no generated pages | Widgets in the main and side columns | Experimental: product fields, and columns that the app sets |
| Vendure | Nobody, every block has an ID | Yes, on all | Blocks, buttons, timeline entries | Extra fields show by themselves, table cells, bulk actions |
| Strapi | Strapi, or a plugin on its own pages | Yes, on every content type | Side panels, actions, zones | Columns, and fields on five admin forms |
| Payload | Nobody, a plugin edits the config | Yes, on all | Tabs, menu items, components around the save controls | Fields, and cells for them |
| Directus | Directus, by kind instead of by page | Inputs and cells only | None, the side panel is fixed | Inputs and cells for chosen fields |
| Backstage | The plugin that owns the page | One page serves every record | Cards, tabs, menu items, links | No columns, only list filters |
| Grafana | Grafana, or a plugin on its own pages | I found no generated pages | Tabs, menu items, buttons | Parts of the data source form |
| Shopify | Shopify only | Same kinds on most types of page | Cards, actions, print actions | Bulk actions, and settings for what the app itself runs |

| Product | An addition gets | Order | Who can move or hide it | Own permission | When it throws |
| --- | --- | --- | --- | --- | --- |
| Medusa | The whole record | Registration | Admins, by dragging | No | The page is replaced |
| Vendure | Page ID, record and form, untyped | Before, instead, after | The app, for menus and home widgets | Yes | The page is replaced (**Inference**) |
| Strapi | Typed record context, but zones are untyped | Plugin order | The app's own code | On home widgets and links | The admin is replaced (**Inference**) |
| Payload | Record ID, user, permissions | Plugin order | The app's own last plugin (**Inference**) | On fields | The view can fail |
| Directus | Value and record key | Set by the project's admin | The project's admin | On fields | Only that part fails |
| Backstage | The record, through a typed hook | Config, then install order | The app's config | Yes | Only that part fails |
| Grafana | Typed context for each place | Registration | Only the place's owner | No | Only that part fails |
| Shopify | Record IDs, typed for each place | Not documented | Staff, by pinning a card for everyone | Queries run as the user | Not found |

## Medusa 2.25.2

- **Places.** A fixed list of zones named by page and column, such as `product.details`, `product.details.side` and `user.list` ([docs](https://docs.medusajs.com/resources/admin-widget-injection-zones), [source](https://github.com/medusajs/medusa/blob/v2.25.2/packages/admin/admin-shared/src/extensions/widgets/constants.ts)).
- **What it gets.** On a details page, the whole record as `data`. On a list, nothing. The author picks the type ([docs](https://docs.medusajs.com/learn/fundamentals/admin/widgets)).
- **Who opens.** Medusa, for its own pages. Since 2.16.0 (June 2026) a plugin can open zones on its own pages through a shared layout component. The build only warns about a zone that Medusa doesn't know, and a plugin's own zones set off the same warning ([docs](https://docs.medusajs.com/learn/fundamentals/admin/custom-injection-zones)).
- **Order.** After the core sections, in registration order ([source](https://github.com/medusajs/medusa/blob/v2.25.2/packages/admin/dashboard/src/dashboard-app/dashboard-app.tsx)). Since 2.17.2 (July 2026) admins drag, hide and move sections, core ones too, for themselves or for everyone ([docs](https://docs.medusajs.com/user-guide/tips/layout-configurations)). I found no way for an app's code to hide a plugin's widget.
- **Permissions.** A widget declares only a zone and an ID ([source](https://github.com/medusajs/medusa/blob/v2.25.2/packages/admin/admin-sdk/src/config/types.ts)). It checks permissions inside. Whole pages can declare them ([docs](https://docs.medusajs.com/resources/enterprise/rbac/admin-customizations)).
- **Failure.** An error in one widget replaces the page with the error screen. Authors handle their own loading states ([docs](https://docs.medusajs.com/resources/troubleshooting/medusa-admin/error-occurred)).
- **What changed.**
  - Names ending in `.before` and `.after` stopped having an effect in 2.17.2, a breaking change in a patch release ([release](https://github.com/medusajs/medusa/releases/tag/v2.17.2)).
  - Order inside a zone was arbitrary ([issue](https://github.com/medusajs/medusa/issues/15240)). A `rank` number was proposed and closed ([PR](https://github.com/medusajs/medusa/pull/14424)). Dragging came instead, partly so that people can swap a core section for their own ([PR](https://github.com/medusajs/medusa/pull/15721)).
  - People still ask for fields inside the product form ([discussion](https://github.com/medusajs/medusa/discussions/17560), October 2026) and for a zone on the home page ([discussion](https://github.com/medusajs/medusa/discussions/18444), December 2026).

## Vendure 3.9.0

- **Places.** Every block on Vendure's own pages has a page ID and a block ID. An extension puts its block before, after or in place of any of them ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/customizing-pages/page-blocks)). It can also add buttons, menu entries, pages, table cells, form inputs and timeline entries ([reference](https://docs.vendure.io/current/framework/reference/dashboard/extensions-api/define-dashboard-extension)).
- **Who opens.** Nobody. The docs list the IDs ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/customizing-pages/extension-targets)).
- **What it gets.** The page ID, the record and the form ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/customizing-pages/page-blocks)). The record's type is `any` ([source](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/dashboard/src/lib/framework/layout-engine/page-provider.tsx)).
- **Generated pages.** Each has a `main-form` and a `custom-fields` block ([source](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/dashboard/src/lib/framework/page/detail-page.tsx)). Fields that a plugin adds to a record on the server show there with no UI code, and a field can require a permission ([docs](https://docs.vendure.io/current/framework/developer-guide/custom-fields)).
- **Order.** Before, instead, after, then registration order. A block tied to one that isn't on the page never shows, and nothing says so ([source](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/dashboard/src/lib/framework/layout-engine/page-layout.tsx)).
- **App control.** An app can remove a home widget by its ID ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/customizing-pages/insights-widgets)) and move or remove menu entries ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/navigation)). I found no such setting for page blocks.
- **Permissions.** Blocks and buttons take `requiresPermission`. On page blocks it was accepted but ignored ([issue](https://github.com/vendurehq/vendure/issues/4678)) until 3.6.3 ([PR](https://github.com/vendurehq/vendure/pull/4679), May 2026).
- **Failure.** There is one error screen for each route ([source](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/dashboard/src/lib/framework/page/use-extended-router.tsx)) and I found none for each block. Authors are told to show their own loading state ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/customizing-pages/page-blocks)).
- **What changed.**
  - Only the first of several blocks on one spot showed until 3.5.1 ([PR](https://github.com/vendurehq/vendure/pull/3937), November 2025).
  - A React dashboard replaced the Angular one, so extensions had to be rewritten ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/migration)).
  - Locked menu entries and a page that explains paid features were built in October 2026 ([PR](https://github.com/vendurehq/vendure/pull/5609)) and removed the day before 3.9.0 ([PR](https://github.com/vendurehq/vendure/pull/6461)). The problem given was that the dashboard showed features that the shop doesn't have ([PR](https://github.com/vendurehq/vendure/pull/6135)).

## Strapi 5.67.0

- **Places.** The record editor has typed calls for side panels, actions and bulk actions ([docs](https://docs.strapi.io/cms/plugins-development/content-manager-apis)). It also has named zones, such as `editView.right-links`, but the docs prefer the calls ([docs](https://docs.strapi.io/cms/plugins-development/admin-injection-zones)). Hooks add table columns ([docs](https://docs.strapi.io/cms/plugins-development/admin-hooks)).
- **New in December 2026, and marked unstable.** Columns and filters on the users, roles, API tokens and audit log lists ([docs](https://docs.strapi.io/cms/plugins-development/list-extensions)). Fields on five admin forms, such as the ones to invite or edit a user ([docs](https://docs.strapi.io/cms/plugins-development/admin-form-extensions)).
- **What it gets.** A panel or action gets the record, its ID and its content type, with types. It returns data, such as a title and content, or a label and `onClick`, and Strapi draws it ([docs](https://docs.strapi.io/cms/plugins-development/content-manager-apis)).
- **Who opens.** Strapi. One editor serves every content type, so its places are on all of them. A plugin can open zones on its own pages ([docs](https://docs.strapi.io/cms/plugins-development/admin-injection-zones)).
- **Order.** Plugin order. An addition can also be a function that gets the current list, Strapi's own entries included, and returns a new one ([docs](https://docs.strapi.io/cms/plugins-development/content-manager-apis)). The app's own code runs after the plugins' ([source](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/admin/admin/src/StrapiApp.tsx)), so it can have the last word (**Inference**).
- **Permissions.** Home widgets declare them ([docs](https://docs.strapi.io/cms/admin-panel-customization/homepage)). Panels and actions don't. They return nothing to hide.
- **Failure.** New menu entries have their own error boundary ([source](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/admin/admin/src/components/MainNav/PluginErrorBoundary.tsx)). For panels, zones and fields I found only the one around the whole admin ([source](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/admin/admin/src/core/apis/router.tsx)).
- **Fields on a form.** The value travels as `plugins.<pluginId>`, and Strapi doesn't store it. The plugin's server part declares a Zod schema and saves to its own table. The two saves aren't one transaction. Users created by SSO, an accepted invite or the command line skip these steps ([docs](https://docs.strapi.io/cms/plugins-development/server-form-extensions)).
- **Read-only reasons.** A plugin's server function returns a reason, or nothing, for a role or a release. The page shows the reason and a disabled form, and the API refuses with the same text. If several plugins return one, the first wins ([docs](https://docs.strapi.io/cms/plugins-development/server-form-extensions)).
- **What changed.**
  - The zone `editView.informations` is declared, but I found nothing in 5.67.0 that shows it ([source](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/content-manager/admin/src/components/InjectionZone.tsx)).
  - The order of plugins changed without notice, which broke the order in zones ([issue](https://github.com/strapi/strapi/issues/20499), 2024).
  - A tall addition covered the whole form on phones ([issue](https://github.com/strapi/strapi/issues/28033), October 2026).
  - In April 2026 an author wanted a column on the user list and a section on a user's page, and had no way to add them ([discussion](https://github.com/strapi/strapi/discussions/26071)). Columns ([PR](https://github.com/strapi/strapi/pull/28741)) and fields on the user form ([PR](https://github.com/strapi/strapi/pull/28753)) came in December, because Strapi's own Spaces plugin needed them.

## Payload 3.97.0

- **Model.** A plugin takes the whole config and returns a changed one ([docs](https://payloadcms.com/docs/plugins/overview)). Nobody opens a place, and a plugin can change any part of the config. Some things aren't in the config: an app has to add a plugin's server functions by hand ([source](https://github.com/payloadcms/payload/blob/v3.97.0/packages/next/src/serverFunctions/handler.ts), [discussion](https://github.com/payloadcms/payload/discussions/16511), May 2026).
- **Places.** Every collection has lists of components around its editor ([docs](https://payloadcms.com/docs/custom-components/edit-view)) and its table ([docs](https://payloadcms.com/docs/custom-components/list-view)), plus tabs ([docs](https://payloadcms.com/docs/custom-components/document-views)). A `ui` field stores nothing and shows a component in the form and the table ([docs](https://payloadcms.com/docs/fields/ui)).
- **What it gets.** In the editor, the record's ID, the user and permissions, but not the record ([source](https://github.com/payloadcms/payload/blob/v3.97.0/packages/next/src/views/Document/renderDocumentSlots.tsx)). Components are named by a path string, so nothing checks that one fits its place (**Inference**).
- **Order.** Plugin order. An experimental `order` number came in April 2026 ([docs](https://payloadcms.com/docs/plugins/plugin-api), [PR](https://github.com/payloadcms/payload/pull/16247)). On a place that holds one component, such as the save button, the last plugin wins (**Inference**).
- **Permissions.** A field's `read` access hides its value ([docs](https://payloadcms.com/docs/access-control/fields)). Components declare none.
- **Failure.** I found no error boundary. An open pull request says that one broken component can take down the view around it ([PR](https://github.com/payloadcms/payload/pull/18536), October 2026). A slow one holds up its page, since nothing shows a loading state around it ([source](https://github.com/payloadcms/payload/blob/v3.97.0/packages/ui/src/elements/RenderServerComponent/index.tsx), **Inference**). A component that isn't in the generated list shows nothing and logs an error ([source](https://github.com/payloadcms/payload/blob/v3.97.0/packages/payload/src/bin/generateImportMap/utilities/getFromImportMap.ts)).
- **What changed.** Version 3 turned every custom component from an import into a path string ([docs](https://payloadcms.com/docs/migration-guide/overview)). Menu items from plugins vanished for people who couldn't create or delete, because the menu itself needed those permissions ([issue](https://github.com/payloadcms/payload/issues/16975), June 2026).
- **User profiles.** The official multi-tenant plugin adds a field to the app's users. An option turns that off, so that the app can place the field itself ([docs](https://payloadcms.com/docs/plugins/multi-tenant)).

## Directus 12.8.0

- **Places.** None on pages. A package adds a kind of thing, such as a field input, a table cell, a dashboard panel or a whole section ([docs](https://directus.com/docs/guides/extensions/app-extensions)). The project's admin picks where an input shows ([docs](https://directus.com/docs/guides/data-model/interfaces)).
- **What it gets.** An input gets the value, the names of its collection and field, and the record's key ([docs](https://directus.com/docs/guides/extensions/app-extensions/interfaces)).
- **Fixed parts.** The panel beside a record is a hard-coded list of revisions, comments, shares and flows ([source](https://github.com/directus/directus/blob/v12.8.0/app/src/modules/content/routes/item.vue)). A flow can add a button to chosen collections ([docs](https://directus.com/docs/guides/flows/triggers)).
- **Permissions.** A field that someone can't read is left out of the form ([source](https://github.com/directus/directus/blob/v12.8.0/app/src/composables/use-permissions/item/lib/get-fields.ts)).
- **Failure.** Each input and cell has its own error boundary. A broken input shows a warning ([source](https://github.com/directus/directus/blob/v12.8.0/app/src/components/v-form/components/form-field-interface.vue)). A broken cell falls back to the plain value ([source](https://github.com/directus/directus/blob/v12.8.0/app/src/views/private/components/render-display.vue)).
- **What changed.** Version 12 redesigned the frame around each page. Two old spots in the page header still work but show their content elsewhere, and some theme settings are gone ([docs](https://directus.com/docs/releases/breaking-changes/version-12)).
- **User profiles.** Any system collection takes extra fields, users included ([docs](https://directus.com/docs/guides/data-model/fields)).
- **Plan limits.** At the seat limit, the user page opens a dialog that offers to save the person as inactive ([source](https://github.com/directus/directus/blob/v12.8.0/app/src/modules/users/routes/item.vue)). This is core code, not an extension.

## Backstage 1.58.0, new frontend system

- **Places.** Each page declares named inputs with types, and an addition says which one it attaches to ([docs](https://backstage.io/docs/frontend-system/architecture/extensions/)). A record's page has cards, tabs, menu items, links and layouts ([docs](https://backstage.io/docs/features/software-catalog/catalog-customization/)). For a table column, the app replaces the whole page (same page).
- **Who opens.** The plugin that owns the page. One page serves every kind of record, and an addition can narrow itself with a `filter`. An input can also accept only its owner's own additions ([docs](https://backstage.io/docs/frontend-system/architecture/extensions/)).
- **What it gets.** A card or tab gets no props and reads the record from a typed hook. A menu item returns a title and a link or click as data ([changelog](https://github.com/backstage/backstage/blob/v1.58.0/plugins/catalog-react/CHANGELOG.md)).
- **App control.** The app's config can turn an addition off by its ID, attach it somewhere else or set its options ([docs](https://backstage.io/docs/frontend-system/building-apps/configuring-extensions/)). It also sets the order: additions listed there come first, and the rest follow in install order ([source](https://github.com/backstage/backstage/blob/v1.58.0/packages/frontend-app-api/src/tree/resolveAppNodeSpecs.ts)).
- **Permissions.** An addition declares the permissions or feature flags it needs. They're checked once at startup, so a change needs a reload ([docs](https://backstage.io/docs/frontend-system/architecture/extensions/)).
- **Failure.** Each addition has its own loading state, and an error message with a retry. It can also hide itself and report the error ([source](https://github.com/backstage/backstage/blob/v1.58.0/packages/frontend-plugin-api/src/components/ExtensionBoundary.tsx)), as each menu item does ([source](https://github.com/backstage/backstage/blob/v1.58.0/plugins/catalog/src/alpha/components/EntityContextMenu/EntityContextMenu.tsx)).
- **What breaks.** Attaching to a missing input logs a warning, outside production only ([source](https://github.com/backstage/backstage/blob/v1.58.0/packages/frontend-app-api/src/tree/instantiateAppNodeTree.tsx)). A new input can say which old ones it `replaces`, so older additions still land ([source](https://github.com/backstage/backstage/blob/v1.58.0/packages/frontend-plugin-api/src/wiring/createExtensionInput.ts)).
- **What changed.**
  - Apps used to place every card by hand, so install guides were long and upgrades hard ([RFC](https://github.com/backstage/backstage/issues/18372), 2023).
  - Attaching one addition to several places came in February 2025 and was dropped a year later ([changelog](https://github.com/backstage/backstage/blob/v1.58.0/packages/frontend-plugin-api/CHANGELOG.md)).
  - Menu items changed from components to data in July 2026, when the page got a new component library ([changelog](https://github.com/backstage/backstage/blob/v1.58.0/plugins/catalog-react/CHANGELOG.md)).
  - A `filter` that can wait for data ([issue](https://github.com/backstage/backstage/issues/31411)) and a place beside the built-in warnings ([issue](https://github.com/backstage/backstage/issues/36592)) were both turned down or lapsed.

## Grafana 13.4.1

- **Places.** Names follow `grafana/<area>/<place>`, and newer ones end in a version, such as `grafana/user/profile/menu/v1`. The source has 38 ([source](https://github.com/grafana/grafana/blob/v13.4.1/packages/grafana-data/src/types/pluginExtensions.ts)) and the docs list eight ([docs](https://grafana.com/developers/plugin-tools/reference/ui-extensions-reference/extension-points)).
- **Who opens.** Grafana, or a plugin on its own pages ([docs](https://grafana.com/developers/plugin-tools/how-to-guides/ui-extensions/create-an-extension-point)).
- **What it gets.** Each place has its own type, but the author names it, so nothing ties the two together ([source](https://github.com/grafana/grafana/blob/v13.4.1/packages/grafana-data/src/types/pluginExtensions.ts)).
- **Order and limits.** Registration order. The owner can limit each plugin, such as to three items in the panel menu ([source](https://github.com/grafana/grafana/blob/v13.4.1/public/app/features/dashboard-scene/scene/PanelMenuBehavior.tsx)). That menu also protects the names of its built-in items ([source](https://github.com/grafana/grafana/blob/v13.4.1/public/app/features/dashboard/utils/appendExtensionsToPanelMenu.ts)).
- **App control.** Administrators asked to allow or block plugins for each place. It was closed as not planned in April 2026 ([issue](https://github.com/grafana/grafana/issues/68888)). The user list has a place for tabs, but it accepts one Grafana plugin only ([source](https://github.com/grafana/grafana/blob/v13.4.1/public/app/features/admin/useUserListTabExtensions.ts)).
- **Permissions.** None declared. A link's `configure` function returns nothing to hide it ([docs](https://grafana.com/developers/plugin-tools/how-to-guides/ui-extensions/register-an-extension)). It can't wait for data, and a maintainer said that changing this would break every place ([issue](https://github.com/grafana/grafana/issues/113725)).
- **Failure.** Since 12.1 (July 2025) each component has its own error boundary ([PR](https://github.com/grafana/grafana/pull/107515)). Before that, one plugin's error could break the view around it ([issue](https://github.com/grafana/grafana/issues/104991)). A link whose `configure` throws is hidden and logged ([source](https://github.com/grafana/grafana/blob/v13.4.1/public/app/features/plugins/extensions/utils.tsx)). The profile page shows as loading until every plugin that adds to it has loaded ([source](https://github.com/grafana/grafana/blob/v13.4.1/public/app/features/profile/UserProfileEditPage.tsx)).
- **What breaks.** A breaking change opens `/v2` beside `/v1` for a while ([docs](https://grafana.com/developers/plugin-tools/how-to-guides/ui-extensions/versioning-extensions)).
- **What changed.** The first API was removed in 12.0 ([PR](https://github.com/grafana/grafana/pull/102102)). Declaring each addition both in code and in `plugin.json` was called error-prone ([issue](https://github.com/grafana/grafana/issues/112778), closed as not planned).

## Shopify admin extensions, API version 2026-10

- **Places.** `admin.<page>.<kind>.render`. Most types of page repeat the same kinds: blocks (cards), actions and bulk actions. Orders and products also take print actions ([docs](https://shopify.dev/docs/api/admin-extensions/latest/targets)). I found none for a table column. The closest to a form field is a settings section for something the app itself runs, such as its own discount ([docs](https://shopify.dev/docs/api/admin-extensions/latest/targets/function-settings)).
- **What it gets.** A block or action gets only the IDs of the records ([source](https://github.com/Shopify/ui-extensions/blob/2026-10-rc/packages/ui-extensions/src/surfaces/admin/api/shared.ts)). It queries the rest with the current user's permissions ([docs](https://shopify.dev/docs/api/admin-extensions/latest/target-apis/core-apis/standard-api)).
- **Who opens.** Only Shopify. Someone has to add and pin a block before it stays ([docs](https://shopify.dev/docs/api/admin-extensions/latest/targets/products)). A pin counts for all staff ([help](https://help.shopify.com/en/manual/apps/install-setup-apps)).
- **Order and limits.** A block sits at the bottom of the page. In April 2026 Shopify staff logged a request to move one higher ([forum](https://community.shopify.dev/t/feature-request-ability-to-move-admin-blocks-higher-on-collection-page/33192)). Content over 300 pixels is folded ([docs](https://shopify.dev/docs/api/admin-extensions/latest/web-components/settings-and-templates/admin-block)).
- **Hiding.** A separate function decides whether an action shows. It can't fetch anything ([docs](https://shopify.dev/docs/api/admin-extensions/latest/target-apis/utility-apis/should-render-api)). A block can only fold ([docs](https://shopify.dev/docs/apps/build/admin/actions-blocks/hide-extensions)).
- **Saving.** A form in a block can use the page's own save bar ([docs](https://shopify.dev/docs/apps/build/admin/actions-blocks/build-admin-block)).
- **Look.** Shopify draws its own components, so extensions got the new admin design with no code changes ([changelog](https://shopify.dev/changelog/posts/prepare-your-app-for-the-shopify-admins-new-look), September 2026).
- **What breaks.** Each extension names an API version, supported for at least 12 months ([docs](https://shopify.dev/docs/api/usage/versioning)). Version 2025-10 dropped the React components ([docs](https://shopify.dev/docs/apps/build/admin/upgrading-to-2025-10)). In December 2026 variants moved onto the product page. Their blocks came along without a release, but staff first said that no code had to change, then corrected it ([forum](https://community.shopify.dev/t/future-of-variant-admin-blocks/40549)).
- **Stale records.** A block that isn't pinned can keep the last record's ID after someone moves to another record ([forum](https://community.shopify.dev/t/bug-admin-order-details-block-render-shows-stale-order-data-on-first-client-side-navigation-shopify-data-is-frozen-no-refresh-mechanism/36075), July to November 2026).

## What it means for Def9

This section is my reading of the evidence above. Treat a line without a link as **Inference**. It gives options and leaves the choice to the developer.

### Where Def9 is today

- A widget already declares its permission ([define-admin.ts](../../../packages/admin-kit/src/define-admin.ts)) and has its own loading state and error message ([module-view.tsx](../../../packages/modules/admin/src/app/modules/module-view.tsx)). Medusa, Vendure and Payload lack one or both.
- A generated record page passes a typed `{ id }` to one `details` component. Only the module that owns the page can set it, and it has no error boundary of its own ([resource-page.tsx](../../../packages/admin-kit/src/resource-page.tsx)).
- The users page is generated. The invites page is written by hand ([invites.tsx](../../../packages/modules/organizations/src/admin/invites.tsx)). Places on generated pages would reach the first and not the second.
- Widgets and menu items have no ID and follow install order. An app can only leave out all of a module's screens ([admin.md](../../../docs/def9/admin.md)).

### Worth copying

- **The same places everywhere.** Strapi and Backstage repeat a few kinds on every record page, and Shopify on most. Medusa's shared layout component does it for pages written by hand. Def9 has a match for both: the generated pages, and `AdminPage`, which every page starts with.
- **An ID and a type that come from the place.** Shopify ties them together. Medusa and Grafana let the author pick the type. **Inference:** if a place declares a Zod schema for what it passes, the wrong type can't compile.
- **Data for buttons, menu items and reasons.** Strapi, Backstage and Grafana links do this. Backstage switched to it when its component library changed.
- **One wrapper for each addition.** `ModuleView` already does this, and tells hooks which module they belong to. Additions that only return data need it too: Backstage wraps each menu item, and Grafana catches errors in `configure`.
- **A declared permission, tested on every kind of place.** Vendure shipped one that did nothing. Payload hid additions because of the menu around them.
- **An ID for each addition, and config to turn off, move or reorder it.** Install order alone caused trouble in Medusa, Strapi and Payload.
- **An error for a place that doesn't exist.** Medusa warns, but about good names too. Backstage warns outside production. Vendure says nothing. Def9 knows every installed module when it builds, so it could refuse (**Inference**).
- **A way to rename a place.** Backstage's `replaces` and Grafana's `/v1` both work.

### Worth avoiding

- Tying additions to parts inside a page (Vendure) or to the whole config (Payload). Every ID becomes a promise (**Inference**).
- Opening places only on request. Medusa and Strapi still get those requests years later.
- Letting one addition win silently, as on Payload's save button. Strapi throws when two plugins replace the same field ([docs](https://docs.strapi.io/cms/plugins-development/admin-form-extensions)).
- Counting on a visibility check in the browser for something only the server knows. Grafana, Backstage and Shopify can't wait in theirs.
- Keeping an addition's state when the page moves to another record, as in Shopify's bug.
- Advertising what a plan lacks. Vendure withdrew that before release.

### Audit log

Its own page can be an ordinary module page, as today. For a record's history, the options are:

- **A. A card or tab on every generated record page.** It passes the module, the resource and the ID. The extension registers once, as in Backstage and Strapi.
- **B. One entry for each resource it knows.** Types are exact, but it misses new modules. Medusa and Shopify work this way.
- **C. The same place on `AdminPage`.** Pages written by hand get it once they pass a record.

Either way, a long history needs a tab, a fold or a page of its own: see Shopify's 300 pixels and Strapi's covered form. Vendure shows the reverse too, where other packages add entries to a timeline that the page owns ([docs](https://docs.vendure.io/current/framework/extending-the-dashboard/customizing-pages/history-entries)).

### Plan limits

The server has to refuse in any case. To say so earlier, the options are:

- **A. A reason from the server.** The extension gives a reason, the page gets it with its data and shows it above a disabled form, and the API refuses with the same text. This is Strapi's read-only reason, which belongs to a form. **Inference:** tied to an operation, it would also reach the hand-written invites page and API clients.
- **B. A hook that returns data**, such as `{ disabled, reason }`, for the page's own button. Strapi and Backstage have such hooks, but for the buttons that an addition brings. It runs in the browser, so it needs its own query and can be out of date.
- **C. A place for a notice above the form.** It's the simplest, as in Medusa and Shopify, but the button still looks usable.

### User profiles

- **A. Fields on the generated form, stored by the extension.** This is Strapi's new form API. Decide what happens to users who never pass through that form, and whether both saves share a transaction.
- **B. Fields on the model itself.** Vendure and Directus show them with no UI code, and a field can carry a permission. The data then sits in another module's table. In Vendure each field adds a column there, so the app needs a migration ([docs](https://docs.vendure.io/current/framework/developer-guide/custom-fields)).
- **C. A card with its own form.** It only needs a place for a card, but people dislike it in Medusa ([discussion](https://github.com/medusajs/medusa/discussions/17560)). Shopify softens it by sharing the save bar, and the kit's `UnsavedChanges` could play that part (**Inference**).

Three limits in Def9 today:

- The generated form only handles text, numbers and choices ([resource-fields.ts](../../../packages/admin-kit/src/resource-fields.ts)), so a photo needs its own input or a card.
- The admin only loads images from the app itself, or inline ones ([admin.ts](../../../packages/frameworks/fastify/src/admin.ts)).
- The generated list shows a name and an ID, so a job title there needs a place for a column. Strapi has one and Backstage doesn't.

### Questions for the developer

1. Do places come with every generated page, with `AdminPage`, or only where a module opens one?
2. Does an addition name one resource, or can it ask for all of them?
3. Who has the last word on order: the extension, the app's config, or each admin?
4. Does a reason belong to an operation or to a page?
5. When a place doesn't exist, does the build fail or warn? What if its module is optional?
6. Can an extension open places too, as plugins can in Medusa, Strapi and Grafana?

## Not found

- **Shopify:** what people see when a block crashes or is slow, any way to reorder blocks, and which staff permission pinning needs. The admin's code is closed.
- **Strapi:** what a page does while an addition loads. The docs don't say.
- **Directus:** any request or plan for places beside a record. Its repository has no discussions.
- **Conflicts I didn't settle by running the code:** Vendure's docs say that a hidden replacement hides the built-in block, but its 3.9.0 code shows the original. Shopify's reference says that a visibility check can't fetch, but its tutorial fetches in one.
- I read source code for the failure claims marked **Inference**, and didn't run any of these products.
