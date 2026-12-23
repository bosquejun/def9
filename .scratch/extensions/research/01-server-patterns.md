# How other frameworks let one package add to another on the server

Researched 23 December 2026 from official docs, source code, changelogs and maintainers' issues. Source links are pinned to the release I read. My own conclusions are marked **Inference**.

Releases read: Backstage 1.58.0, Medusa 2.25.2, Payload 3.97.0 and its v4 guide, Vendure 3.9.0 and its v4 branch, Strapi 5.67.0, Directus 12.8.0, Better Auth 1.7.31 and WordPress 7.2.

## Answer

No framework here solves all three test cases with one mechanism.

- **Seeing everything** works where the host owns the step. Medusa, Strapi and Directus built their audit logs into the host. Most WordPress code offers only named hooks, so Stream, an audit plugin, ships 23 hand-written connectors.
- **Refusing something** is clearest in Vendure. Many checks share one place, each can only refuse, and the caller gets one declared error. Limits fail in two ways: a path forgets to check, or two requests pass the check together. Better Auth had to fix both.
- **Extra fields** are columns on the target's table, or records of their own. Columns reach the API and admin by themselves, but tie two packages' names and migrations together. Own records stay apart, but something must show, validate and delete them.

**Inference:** this favours three narrow places over one step that can change anything. WordPress is the counter-example. In 2026 it added general steps around its newest typed operations, because plugins had built their own.

## Comparison

A dash means I didn't check it. The sections below hold the sources.

### Steps around an operation

|             | Who opens the place                                     | The target is named by                   | Can target everything                                   | Can refuse or change                                                     | Several packages at once                                       | Errors                                        | Inside the write's transaction                                                   |
| ----------- | ------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| Backstage   | Each plugin's author. The host for HTTP and permissions | Imported extension point                 | One plugin per module. The policy sees every permission | Catalog steps: both. Permission policy: refuse                           | Priority number. One policy per app                            | Any                                           | No, a background loop                                                            |
| Medusa      | Each workflow's author. The host for HTTP               | Imported workflow, or a URL pattern      | HTTP only                                               | Both                                                                     | One handler per hook. Middleware by pattern, then config order | Any                                           | No, undo steps instead                                                           |
| Payload     | Nobody. The whole config is open                        | Name in the config                       | Yes, by looping                                         | Both                                                                     | List order, or a number                                        | Any                                           | Yes, if the hook passes the request on                                           |
| Vendure     | The author for orders. The host for events and GraphQL  | Config key, event class or mutation name | Events and GraphQL                                      | Interceptors and blocking events: refuse only. A replaced mutation: both | Registration order. Events can name each other                 | Interceptors: one declared error. Others: any | Interceptors and blocking events: yes                                            |
| Strapi      | The host                                                | ID strings                               | Yes                                                     | Both                                                                     | Registration order                                             | Any                                           | Middleware: no. Lifecycles: yes                                                  |
| Directus    | The host                                                | Event name string                        | Yes, with gaps                                          | Both                                                                     | No way to set it                                               | Any                                           | Create: yes. Update and delete: no                                               |
| Better Auth | The host. Some plugins open more                        | A match on the path, or a core model     | Yes                                                     | Both                                                                     | App first, then list order                                     | Any                                           | Endpoint hooks: no. Database hooks: those before a write, if transactions are on |
| WordPress   | Core, and each plugin's author                          | Hook name string                         | Watch: yes. Change: REST and typed operations           | Both                                                                     | Priority number, then order added                              | Any                                           | -                                                                                |

### Extra fields on another package's records

|                   | Stored in                         | In the API and admin                           | In the API docs                  | Validated by                                 | Types                  | When the record is deleted        | Two packages use one name      |
| ----------------- | --------------------------------- | ---------------------------------------------- | -------------------------------- | -------------------------------------------- | ---------------------- | --------------------------------- | ------------------------------ |
| Backstage catalog | The entity's own JSON             | Kept as sent                                   | -                                | Nothing, unless an alpha layer adds a schema | -                      | They go with it                   | The later layer wins, silently |
| Medusa            | Own table, plus a link table      | Read on request. Written on listed routes only | -                                | One validator per route                      | Any record             | They stay until code deletes them | No clash, tables are separate  |
| Payload           | Same table                        | By themselves                                  | GraphQL schema only              | Rules on the field                           | Generated by a command | They go with it                   | Startup fails                  |
| Vendure           | Same table                        | By themselves, under `customFields`            | GraphQL schema                   | Rules on the field                           | Written by hand        | Customers are only marked deleted | Startup fails                  |
| Strapi            | Same table                        | By themselves. Sign-up needs a list            | OpenAPI file, by a command       | Rules on the field                           | Generated by a command | They go with it                   | The app writes the only list   |
| Directus          | Same table                        | By themselves                                  | OpenAPI, from the live schema    | Rules on the field                           | Written by hand        | They go with it                   | The second is refused          |
| Better Auth       | Same table                        | By themselves                                  | OpenAPI, input on two paths only | A schema on the field                        | Inferred               | They go with it                   | The later one wins, silently   |
| WordPress         | Separate table, one row per field | Opt in, then under `meta`                      | The field's schema               | The same schema, for API calls               | None, it's PHP         | Core deletes them                 | The later one wins, silently   |

## Backstage

- **Adding and targeting.** A plugin's author creates an _extension point_: a typed object with an ID. Another package adds a _module_. It declares its own ID, the one plugin it [extends](https://backstage.io/docs/backend-system/architecture/modules) and the extension points it needs, then [calls their methods at startup](https://backstage.io/docs/backend-system/architecture/extension-points). Asking for another plugin's extension point [throws at startup](https://github.com/backstage/backstage/blob/v1.58.0/packages/backend-app-api/src/wiring/BackendInitializer.ts#L292-L320).
- **Who opens places.** Each author. The docs prefer [many small places to a few big ones](https://backstage.io/docs/backend-system/architecture/extension-points). The host owns what spans plugins, such as [HTTP middleware](https://backstage.io/docs/backend-system/core-services/root-http-router).
- **Around an operation.** The catalog's author opened one pipeline, where a processor can [change or reject an entity](https://github.com/backstage/backstage/blob/v1.58.0/plugins/catalog-node/src/api/processor.ts). Order is a number, and the app's config can [change it or switch a processor off](https://github.com/backstage/backstage/blob/v1.58.0/plugins/catalog-backend/src/service/util.ts#L151-L192).
- **Refusing.** One [permission policy](https://backstage.io/docs/permissions/writing-a-policy) decides for every plugin, by permission name. The app picks it, and a second one [throws](https://github.com/backstage/backstage/blob/v1.58.0/plugins/permission-backend/src/plugin.ts#L31-L36). Each plugin still has to [ask it and enforce the answer](https://backstage.io/docs/permissions/concepts).
- **Extra fields.** The catalog stores unknown fields as they are. The docs warn that they can [collide with later core fields](https://backstage.io/docs/features/software-catalog/extending-the-model). [Model layers](https://backstage.io/docs/features/software-catalog/catalog-model-layers), still alpha, merge JSON Schema into a kind at startup. When two layers set one field, [the later one wins](https://github.com/backstage/backstage/blob/v1.58.0/packages/catalog-model/src/model/jsonSchema/mergeJsonSchemas.ts#L56-L74).
- **Audit.** The host supplies an [auditor](https://backstage.io/docs/backend-system/core-services/auditor) that each author calls by hand. Storage and viewing were [left to plugins](https://github.com/backstage/backstage/blob/v1.58.0/beps/0011-event-auditor/README.md#non-goals). **Inference:** no package can record everything unless every author takes part.
- **When the target changes.** Authors should only add. To break a place, [deprecate it and add another](https://backstage.io/docs/backend-system/architecture/extension-points) under a new name.
- **Changed later.** Adding permission rules began as the catalog's own extension point, then [moved to a host-wide registry](https://github.com/backstage/backstage/blob/v1.58.0/plugins/catalog-node/CHANGELOG.md#L864). **Inference:** a need that many plugins share ends up with the host.

## Medusa

- **Adding and targeting.** A workflow's author places _hooks_ by hand. Another package imports the workflow and [attaches a handler](https://docs.medusajs.com/learn/fundamentals/workflows/workflow-hooks), so the target is typed. HTTP middleware names a [URL pattern](https://docs.medusajs.com/learn/fundamentals/api-routes/middlewares) instead.
- **Around an operation.** A handler can throw to stop the workflow, and some hooks use the value it returns. A second handler for one hook [throws at startup](https://github.com/medusajs/medusa/blob/v2.25.2/packages/core/workflows-sdk/src/utils/composer/create-hook.ts).
- **Coverage.** I counted 343 workflows and 98 hooks in [the core](https://github.com/medusajs/medusa/tree/v2.25.2/packages/core/core-flows/src). The [invite workflows](https://github.com/medusajs/medusa/blob/v2.25.2/packages/core/core-flows/src/invite/workflows/create-invites.ts) have none. **Inference:** refusing an eleventh member takes URL middleware or a copied route.
- **Transactions.** There is no shared one. An error [runs each finished step's undo function](https://docs.medusajs.com/learn/fundamentals/workflows/errors).
- **Extra fields.** A package keeps its own table and [links it](https://docs.medusajs.com/learn/fundamentals/module-links). Input arrives in `additional_data`, on [listed routes](https://docs.medusajs.com/learn/fundamentals/api-routes/additional-data), typed as [any record](https://github.com/medusajs/medusa/blob/v2.25.2/packages/core/types/src/http/common/additional_data.ts). Only the [first matching validator](https://github.com/medusajs/medusa/blob/v2.25.2/packages/core/framework/src/http/routes-finder.ts#L92-L114) runs, so two packages can't both check one route. The guide for [extending a customer](https://docs.medusajs.com/resources/commerce-modules/customer/extend) has six steps.
- **Deleting.** Deleting a record [doesn't touch its links](https://docs.medusajs.com/learn/fundamentals/module-links/link). Code has to call the link's own delete.
- **Audit.** A paid module inside the host's HTTP layer. It [records every admin write](https://docs.medusajs.com/resources/enterprise/audit/record-api-requests), refused ones too, after the answer is sent. It never stores bodies. A route names the fields worth keeping. Work outside HTTP has to be [recorded by hand](https://docs.medusajs.com/resources/enterprise/audit/record-custom-audit-logs).
- **When the target changes.** Renaming a linked module or table makes the migration [offer to drop the link table](https://docs.medusajs.com/learn/fundamentals/module-links), unless the old name is pinned.
- **Regretted.** Version 1 let packages subclass core code. The maintainers found that [complex and hard to maintain](https://docs.medusajs.com/learn/introduction/from-v1-to-v2). The one-handler rule hurts too: a plugin and an app that both used one hook [crashed at startup](https://github.com/medusajs/medusa/issues/11968). A maintainer called the case fair, and the issue closed as stale.

## Payload

- **Adding and targeting.** A plugin is a [function that takes the whole config and returns a changed one](https://payloadcms.com/docs/plugins/overview). It finds a collection by name, or loops over all of them.
- **Around an operation.** [Hooks](https://payloadcms.com/docs/hooks/collections) are lists that run in turn. They can change input and output, or throw. On create, the first one runs [before the access check](https://github.com/payloadcms/payload/blob/v3.97.0/packages/payload/src/collections/operations/create.ts#L133-L231).
- **Transactions.** A hook joins the write's transaction only if it [passes the request on](https://payloadcms.com/docs/database/transactions).
- **Extra fields.** They join the collection's config, so the table, REST, GraphQL, admin and [generated types](https://payloadcms.com/docs/typescript/generating-types) follow. Each field carries [its own validation](https://payloadcms.com/docs/fields/overview#validation). A repeated name [stops startup](https://github.com/payloadcms/payload/blob/v3.97.0/packages/payload/src/fields/config/sanitize.ts#L306-L308).
- **Deleting.** The multi-tenant plugin adds a hook that [deletes a tenant's documents](https://github.com/payloadcms/payload/blob/v3.97.0/packages/plugin-multi-tenant/src/hooks/afterTenantDelete.ts) along with the tenant.
- **Changed later.** Plugins ran in list order until April 2026, when [order numbers and plugin IDs](https://github.com/payloadcms/payload/pull/16247) arrived, still marked [experimental](https://payloadcms.com/docs/plugins/plugin-api). In v4, a field that a plugin adds to users [no longer type-checks](https://github.com/payloadcms/payload/blob/main/docs/migration-guide/v4.mdx) until the plugin declares its type. Storage adapters moved out of the plugin list, because they must be ready before any plugin runs.

## Vendure

- **Adding and targeting.** A [plugin](https://docs.vendure.io/current/framework/developer-guide/plugins) is a class that can change any part of the config. It can match [every event](https://docs.vendure.io/current/framework/developer-guide/events), see every GraphQL call through an [Apollo plugin](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/core/src/config/vendure-config.ts#L285-L295), or [replace a built-in mutation](https://docs.vendure.io/current/framework/developer-guide/extend-graphql-api#override-built-in-resolvers) by using its name. It states the Vendure versions it supports, and a mismatch [stops startup](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/core/src/bootstrap.ts#L368-L400).
- **Refusing.** [Order interceptors](https://docs.vendure.io/current/framework/reference/typescript-api/orders/order-interceptor) are a list. Each one returns a reason or nothing. The [first reason wins](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/core/src/service/services/order.service.ts#L766-L780), and the caller gets [one declared error](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/core/src/api/schema/common/common-error-results.graphql#L100-L117) that carries it. They run inside [the mutation's transaction](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/core/src/api/resolvers/shop/shop-order.resolver.ts#L332-L335). My own minimal version:

  ```ts
  orderInterceptors: [{ willAddItemToOrder: (ctx, order, item) => (item.quantity > 10 ? "At most ten" : undefined) }];
  ```

- **Why they exist.** Before 3.1, a plugin had to re-implement the whole mutation. The maintainer found that [error-prone, and it missed direct service calls](https://github.com/vendurehq/vendure/issues/2123).
- **Watching.** [Event subscribers](https://docs.vendure.io/current/framework/developer-guide/events) run after the commit and can't fail the operation. _Blocking_ handlers run in the publisher's transaction and can.
- **Extra fields.** [Custom fields](https://docs.vendure.io/current/framework/developer-guide/custom-fields) are columns on the target's table, grouped under `customFields`. GraphQL types, filters, sorting and admin inputs follow. Rules such as `pattern`, `readonly` and `requiresPermission` sit on the field. TypeScript needs a declaration written by hand. A clash [stops startup](https://github.com/vendurehq/vendure/blob/v3.9.0/packages/core/src/entity/validate-custom-fields-config.ts#L87-L120).
- **Went wrong.** Removing all items at once [skipped the interceptors](https://github.com/vendurehq/vendure/issues/3578) until 3.3.4, six months after they shipped. Blocking handlers are ordered by naming each other. Two bugs in that were [fixed in November 2026](https://github.com/vendurehq/vendure/blob/v3.9.0/CHANGELOG.md#L109-L112), and [another fix is open](https://github.com/vendurehq/vendure/pull/5733).
- **When the target changes.** From v4 a plugin can [ship its own database upgrade steps](https://github.com/vendurehq/vendure/blob/major/docs/docs/guides/developer-guide/migrating-from-v3/plugin-upgrade-steps.mdx).

## Strapi

- **Adding and targeting.** [Document Service middleware](https://docs.strapi.io/cms/api/document-service/middlewares) is one global list. Each handler checks the content type's ID and the action, both strings.
- **Around an operation.** A handler can change input and output, or throw. It runs in [registration order](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/core/src/services/document-service/middlewares/middleware-manager.ts), [outside the write's transaction](https://github.com/strapi/strapi/blob/v5.67.0/docs/docs/architecture/05-document-write-path.md#L77). A publish done as part of a create [doesn't pass through again](https://github.com/strapi/strapi/blob/v5.67.0/docs/docs/architecture/05-document-write-path.md#L121), so a check on publishing misses it. Database lifecycles run [inside the transaction](https://github.com/strapi/strapi/blob/v5.67.0/docs/docs/architecture/05-document-write-path.md#L140) but [after validation](https://github.com/strapi/strapi/blob/v5.67.0/docs/docs/architecture/05-document-write-path.md#L132), so nothing checks what they add.
- **Extra fields.** The app reshapes a plugin's content type with [files of its own](https://docs.strapi.io/cms/plugins-development/plugins-extension). Its columns, [types](https://docs.strapi.io/cms/typescript/development) and API follow, with [rules on each field](https://docs.strapi.io/cms/backend-customization/models#validations). An experimental command [writes an OpenAPI file](https://docs.strapi.io/cms/api/openapi).
- **When the target changes.** The app's file [replaces the plugin's whole field list](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/core/src/loaders/plugins/index.ts#L57-L60). **Inference:** a field that a plugin update adds goes missing. The docs [warn](https://docs.strapi.io/cms/plugins-development/plugins-extension) that any update can break this, that migration guides won't cover it, and suggest a fork for bigger changes.
- **Audit.** A [paid feature of the host](https://docs.strapi.io/cms/features/audit-logs). It hears every event but [saves only those on a list](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/admin/ee/server/src/audit-logs/services/lifecycles.ts) or [registered by a package](https://github.com/strapi/strapi/blob/v5.67.0/docs/docs/packages/core/admin/ee/audit-logs.md). The docs page lists new kinds in release after release, from 5.53 to 5.61. Entries are saved after the commit, and a failed save is [only logged](https://github.com/strapi/strapi/blob/v5.67.0/packages/core/admin/ee/server/src/audit-logs/services/lifecycles.ts#L246-L260).
- **Changed later.** Version 5 refuses extra fields at sign-up [unless the app lists them](https://docs.strapi.io/cms/migration/v4-to-v5/breaking-changes/register-allowed-fields). Version 4 accepted them all.

## Directus

- **Adding and targeting.** A [hook extension](https://directus.com/docs/guides/extensions/api-extensions/hooks) names an event: every collection's create, or one collection's. The same page lists the gaps, such as file uploads.
- **Around an operation.** _Filters_ run first and can change the payload or throw. _Actions_ run after, and their errors are [only logged](https://github.com/directus/directus/blob/v12.8.0/api/src/emitter.ts#L34-L72). A create's filter runs [inside the write's transaction](https://github.com/directus/directus/blob/v12.8.0/api/src/services/items.ts#L154-L175). An update's runs [before it opens](https://github.com/directus/directus/blob/v12.8.0/api/src/services/items.ts#L758-L817).
- **Errors.** An extension makes its own, and is told to [put its name in the code](https://directus.com/docs/releases/breaking-changes/version-10).
- **Extra fields.** A project can [add fields to system collections](https://directus.com/docs/guides/data-model/fields), users included. The server checks [each field's rules](https://github.com/directus/directus/blob/v12.8.0/api/src/permissions/modules/process-payload/process-payload.ts#L84-L127), and its OpenAPI output [follows the live schema](https://github.com/directus/directus/blob/v12.8.0/api/src/services/specifications.ts#L70-L72). A name that exists [is refused](https://github.com/directus/directus/blob/v12.8.0/api/src/services/fields.ts#L377-L382). SDK types are [written by hand](https://directus.com/docs/guides/connect/sdk).
- **Limits.** Its own seat limit counts [before and after the write, in one transaction](https://github.com/directus/directus/blob/v12.8.0/api/src/utils/validate-user-count-integrity.ts#L47-L72). I found no lock around the count. **Inference:** on a database that runs both at once, two new users could still pass together.
- **Audit.** The host writes [activity and revisions](https://github.com/directus/directus/blob/v12.8.0/api/src/services/items.ts#L330-L390) in the same transaction as the change.
- **Went wrong.** Since 11.13, delete filters run [before the permission check](https://directus.com/docs/releases/breaking-changes/version-11), so also for callers who are then refused. An extension that fails to load is [only logged by default](https://github.com/directus/directus/blob/v12.8.0/api/src/extensions/manager.ts#L1031-L1047). **Inference:** a limit could switch off without anyone noticing.

## Better Auth

- **Adding and targeting.** A [plugin](https://better-auth.com/docs/concepts/plugins) is an object with endpoints, a schema and hooks. Each hook has a match function, usually on the path, so one hook can match every endpoint.
- **Around an operation.** A hook can change the input, answer early, throw, or replace the output. The app's hooks run first, then plugins in [list order](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/api/dispatch.ts#L292-L330). [Database hooks](https://better-auth.com/docs/concepts/database) cover four core models and can cancel a write. Those before a write join its transaction, but the [Drizzle](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/drizzle-adapter/src/drizzle-adapter.ts#L160-L167) and [Prisma](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/prisma-adapter/src/prisma-adapter.ts#L49-L56) adapters leave transactions off by default.
- **Places a plugin opens.** The [organization plugin](https://better-auth.com/docs/plugins/organization) takes before and after hooks, and limits such as `membershipLimit`, from the app. I found no supported way for another plugin to add to them. The Stripe plugin [wraps the app's functions by hand](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/stripe/src/index.ts#L254-L285).
- **Limits.** Version 1.6.17 fixed two bugs in the team limit: [two invitations accepted together](https://github.com/better-auth/better-auth/pull/9993) could pass it, and [two other paths skipped it](https://github.com/better-auth/better-auth/pull/10002). Teams now [reserve a seat in one conditional update](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/plugins/organization/adapter.ts#L89-L109). The organization limit still [counts first and adds later](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/plugins/organization/routes/crud-invites.ts#L714-L739).
- **Extra fields.** A plugin adds columns to `user`, and they show on every endpoint that returns one, with [inferred types](https://better-auth.com/docs/concepts/typescript). A field can carry [a schema](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/db/schema.ts#L177-L190), such as one from Zod. If two plugins use one name, [the later wins](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/core/src/db/get-tables.ts#L30-L48). Callers can write a plugin's field unless it opts out, which a [note in the source](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/db/schema.ts#L43-L47) wants to reverse.
- **Deleting.** A plugin's own table can point at `user`, and by default its rows [go with the user](https://better-auth.com/docs/concepts/plugins).
- **Changed later.** Version 1.7 gave the OAuth provider [its own way to be extended](https://better-auth.com/docs/guides/1-7-upgrade-guide), to replace patches and forks. The guide warns that an addition in the old shape can run without ever taking effect.

## WordPress

- **Adding and targeting.** A plugin attaches a function to a hook name, with a priority number. _Actions_ watch. _Filters_ get a value and return one, each receiving [the last one's result](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-includes/class-wp-hook.php#L340-L385). Core opens hooks, and [plugin authors are told to as well](https://developer.wordpress.org/plugins/hooks/custom-hooks/), with a prefix so that names don't collide.
- **Everything at once.** The `all` hook hears every hook, but [what it returns is ignored](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-includes/plugin.php#L169-L205). [Stream](https://github.com/xwp/stream/tree/v4.5.2/connectors) instead has 23 connectors, each a [list of hook names](https://github.com/xwp/stream/blob/v4.5.2/connectors/class-connector-users.php#L27-L41) for one target. REST requests are the exception. Each one passes through [filters that can refuse it](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-includes/rest-api/class-wp-rest-server.php#L1436-L1456), before the permission check.
- **Typed operations.** An [ability](https://make.wordpress.org/core/2025/11/10/abilities-api-in-wordpress-6-9/) has a name, input and output schemas, a permission check and a handler, much like a Def9 operation. In 6.9 a plugin could change how one is registered, but only watch it run. Filters for each stage had been [proposed and dropped](https://github.com/WordPress/abilities-api/issues/39), since changing the registration seemed enough. 7.1 [added them](https://make.wordpress.org/core/2026/07/29/new-execution-lifecycle-filters-for-the-abilities-api-in-wordpress-7-1/), because plugins had [built parallel hooks on top](https://github.com/WordPress/wordpress-develop/pull/11731). The order in 7.2, with the steps a plugin can add in capitals:

  ```text
  WATCH ANY CALL → ANSWER EARLY → CHANGE INPUT → validate → permission → CHANGE THE VERDICT
    → WATCH BEFORE → handler → CHANGE OUTPUT → validate → WATCH AFTER
  ```

  - Changes come before each validation, so the schemas [check the result](https://github.com/WordPress/wordpress-develop/pull/11731). But another filter can [override a failed validation](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-includes/abilities-api/class-wp-ability.php#L674-L702).
  - The first step exists because the older ones [never saw refused calls](https://github.com/WordPress/wordpress-develop/commit/1f35f01b30). It suits [auditing](https://make.wordpress.org/core/2026/07/31/abilities-api-improvements-in-wordpress-7-1/), with a warning that raw input can hold secrets.
  - Answering early skips validation and permission. Changing the verdict can also grant access. The [announcement](https://make.wordpress.org/core/2026/07/29/new-execution-lifecycle-filters-for-the-abilities-api-in-wordpress-7-1/) asks for care with both.

- **Extra fields.** User fields go in [a separate table](https://developer.wordpress.org/plugins/users/working-with-user-metadata/), one row per field. Registering a field gives it a type and a permission check, and [showing it in the API is off by default](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-includes/meta.php#L1500-L1520). Shown fields sit [under `meta`](https://developer.wordpress.org/rest-api/extending-the-rest-api/modifying-responses/), and [their schemas](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-includes/rest-api/fields/class-wp-rest-meta-fields.php#L526-L545) join the route's.
- **Deleting.** Core [deletes the fields with the user](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-admin/includes/user.php#L386-L469), and fires hooks before and after for plugins with tables of their own.

What many years did to it:

- **Places last.** A deprecated hook [keeps running, with a notice for developers](https://github.com/WordPress/wordpress-develop/blob/7.2.0/src/wp-includes/plugin.php#L709-L775). WooCommerce, a plugin that many others extend, tells its own developers that [each hook is a commitment](https://developer.woocommerce.com/docs/extensions/core-concepts/adding-actions-and-filters/) that slows later changes. It prefers reusing an old hook, or a before and after pair that only watches.
- **Going around the API breaks.** When 4.7 turned the hook list into an object, code that [wrote to it directly](https://make.wordpress.org/core/2016/09/08/wp_hook-next-generation-actions-and-filters/) hit a fatal error.
- **The data is part of the promise.** 7.2 [changed how one value reaches its hooks](https://developer.wordpress.org/news/2026/12/whats-new-for-developers-december-2026/), and plugins that use it need an edit.
- **Dependencies came late.** Since 6.5 a plugin can require another, but [not a version of it](https://make.wordpress.org/core/2024/03/05/introducing-plugin-dependencies-in-wordpress-6-5/), so authors still check by hand.

## What it means for Def9

These are options with their evidence. The developer decides. Everything here without a link is **Inference**.

### Audit log

- **A. Def9 runs watching steps around every operation.** Medusa, Directus and WordPress abilities do this. Def9's [in-process calls run the same pipeline](../../../docs/def9/security.md), so one step would also see what Medusa's HTTP log misses. The [roadmap](../../../docs/def9/roadmap.md) already expects this.
- **B. Each Module announces what it did.** This is Backstage's auditor, and Def9's events today. It describes things better, but a forgotten call leaves a hole. Strapi's list took many releases to fill.
- **Both.** Def9 records that a call happened, and the contract names what is worth keeping, as Medusa's route setting does.

Worth copying: record refused calls, and keep no input or output unless the operation names the fields.

To choose: save the entry in the change's own transaction, like Directus, or afterwards, like Medusa and Strapi. The first never loses a change, but a refused call commits nothing, so it needs another way in. The second can lose entries, but never fails an operation. Def9's [`transaction()` covers one Module](../../../docs/def9/data-layer.md#transactions), so the first would change that rule.

### Plan limits

- **A. The Module asks for the number.** Better Auth's `membershipLimit` works like this. The Module asks first, then counts and refuses inside its own transaction, with its own declared error. The count holds, because Def9's transactions [run as if one at a time](../../../docs/def9/data-layer.md#transactions). It fits today's [Extension points](../../../docs/def9/composition.md#extension-points-and-bindings): one answer, bound in the app's config. But only limits the author thought of exist, and two Extensions can't both answer.
- **B. The Module opens a place where anyone can refuse.** This is Vendure's interceptor. Several can share it, because refusals never conflict. The author has to call it on every path, and both Vendure and Better Auth missed some. Def9 has nothing like it yet: [a second binding fails, and one that throws becomes a `500`](../../../docs/def9/composition.md#rules). A check called inside the transaction also couldn't ask billing for the plan, because [a transaction covers one Module](../../../docs/def9/data-layer.md#transactions).
- **C. Def9 runs refusing steps before any operation.** Strapi, Better Auth and WordPress do this, and no author has to plan for it. But the Extension must know every operation that leads to a new Member, such as sending an Invite and accepting one. It also runs before the handler's transaction, so two people could take the last place together.

Worth copying: one declared error that carries the reason, as in Vendure. Elsewhere an extension can throw anything, which Def9's contracts rule out.

Worth avoiding: checks that run before the permission check (Payload, Directus), steps that can also grant access (WordPress), and a check that fails to load without stopping startup (Directus).

### User profiles

- **A. Own records, shown on the user.** Medusa's links and WordPress's user fields. It keeps each Module's migrations apart, and matches the planned [links](../../../docs/def9/composition.md#links). Medusa shows how much work it can become. WordPress shows that it can be small: register a field, opt in to the API, and let core delete it.
- **B. Columns on the auth Module's table.** Vendure, Payload and Better Auth. Least work, and filtering and sorting come with it. But two packages share one table's migrations and names, and types are the weak spot. Vendure and Payload v4 both ask for a declaration written by hand.

Worth copying either way:

- **Group added fields under one key**, as Vendure and WordPress do, so a later core field can't collide. A key per Extension would also keep two Extensions apart.
- **Refuse input until a field is opened.** Strapi changed to this, and Better Auth's source wants to.
- **Say who deletes.** WordPress core does it, a foreign key does it in Better Auth, and in Medusa nobody does. Def9's planned links [leave rows behind](../../../docs/def9/composition.md#limits-in-v1). The auth Module has no event for a removed user today, and only the app can listen to events.
- **Derive the docs from the same declaration.** Better Auth's API docs add plugin fields to the input of [two fixed paths](https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/plugins/open-api/generator.ts#L459-L463).

### For all three

- **Name a target by an imported value**, as Backstage and Medusa do. Then a renamed target fails at type-check. A string that matches nothing fails quietly.
- **Avoid needing an order.** Steps that only watch or only refuse don't need one. Payload added numbers late, and Vendure's scheme of handlers naming each other is still being fixed. If order matters, let the app set it, as Backstage does.
- **Be slow to let a step change things.** Returned values are why Medusa allows one handler. If Def9 allows it, WordPress's order keeps contracts true: change first, then validate. Its filter that overrides a failed validation would undo that.
- **Split who opens places.** Backstage, Medusa and WordPress all do: the host for what spans packages, the author for the rest.
- **Open few places, and expect to keep them.** Replace one by adding another beside it, as Backstage advises.
- **Check the supported version at startup**, as Vendure does. WordPress plugins can't ask that of each other.

## Not found

- **WordPress's own tickets.** Its tracker refuses automated reading, so the reasons above come from announcements, commits and GitHub.
- **A limit from outside that holds under two requests at once.** Better Auth solved it for teams inside the target's own code. Vendure's interceptors run in the mutation's transaction, but I didn't test whether that is enough.
- **An extension that ships fields for another package in Strapi or Directus.** The docs describe the app or project adding them.
- **A built-in OpenAPI file in Payload.** I found none in its packages.
- **Costs.** I found no recent figures for how much steps around every operation slow an app down.
- **Medusa events.** The local event bus can hear every event. I couldn't confirm that the Redis one can.
