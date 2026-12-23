# How extensible products let a plugin add to search

Researched 23 December 2026 from official docs, source code, changelogs and maintainers' issues. Source links are pinned to the commit read, except issues, pull requests and a few pages marked "current". Statements without a link, and everything under "What suits Def9", are inference.

## Summary

- Two shapes recur. A **declared entry** has a title, keywords and a link or a callback, and the host filters and ranks it. A **provider** gets the search text and returns records.
- VS Code, Raycast, Grafana and Medusa's shortcuts use declared entries. Kibana's providers and WordPress' loaders run plugin code on each search. Medusa sits between them: a plugin declares an entity and a mapping function, and one server route does the searching.
- Strapi and Directus have no palette to extend. Sanity has a document search that plugins can't add entries to. Payload's palette is in the v4 beta and closed to plugins so far.
- Permissions are where search went wrong. Kibana and Medusa each had search return records the user wasn't allowed to see, and fixed it by checking on the server. For pages, WordPress and Payload reuse the rule that builds the menu.
- Nobody compares relevance well across sources. Kibana trusts a 1 to 100 score from each provider. Medusa refuses to merge and shows one group per entity.
- Kibana had to add per-provider error handling after one failure emptied everyone's results. WordPress was asked for the same protection and closed the request without it.
- For Def9, the evidence points towards pages derived from nav, actions declared as data, and records that name an existing list operation. The developer decides.

## Comparison

"Runs code" means code the plugin supplies runs when an entry is chosen.

| Product          | Plugin declares                            | Runs code             | Records from a server                                | Hiding entries                                          | Order and limits                                 | Slow or failing                                                           |
| ---------------- | ------------------------------------------ | --------------------- | ---------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------- |
| VS Code          | Command in `package.json`, handler in code | Yes                   | Not in the palette. Symbols have a separate provider | `when` clause on context, not user permissions          | Recent first, then name. No cap per extension    | Waits up to 800 ms once for registration. A failed command shows a dialog |
| Raycast          | Command in the manifest                    | Yes                   | Only inside an opened command                        | User enables or disables commands                       | Root ranking not published                       | Each extension is isolated                                                |
| Kibana           | Provider with `find()`                     | No, results are URLs  | Provider on the server, with the user's own client   | Provider's duty, using the request's capabilities       | Score from the provider, 40 per provider         | 30 s limit. A failing provider is dropped                                 |
| Grafana          | Link with a path or `onClick`              | Yes                   | Not supported, requested since 2024                  | `configure()` returns `undefined`                       | Fixed priority below core entries, 80 per plugin | Waits for plugins to load. A throwing `configure()` hides the link        |
| WordPress        | Command, or loader hook                    | Yes                   | Loader hook fetches, given the search text           | Menu entries by capability. Others check for themselves | Text match, plus recent. Loaders cap themselves  | Others still show while one loads. No error boundary                      |
| Medusa           | Entity: label, shortcut, `transform()`     | No, results are paths | One route for all entities                           | Server drops unreadable entities                        | One group per entity, 3 results each             | One request, so all entities share its fate                               |
| Payload v4 beta  | Nothing yet                                | -                     | Not in the palette                                   | Same rule as the sidebar                                | Two built-in groups                              | -                                                                         |
| Sanity           | Nothing. Can replace the navbar            | -                     | Built-in document search                             | -                                                       | -                                                | -                                                                         |
| Strapi, Directus | No palette or global search                | -                     | -                                                    | -                                                       | -                                                | -                                                                         |

## Products with an extension point

### VS Code

- **Declares.** `contributes.commands: [{ command, title, category }]`. Commands show in the palette by default, and the category becomes a prefix ([contribution points][vsc-contrib]).
- **Runs code.** Choosing a command activates the extension that owns it, so the list needs no extension code ([contribution points][vsc-contrib]).
- **Records.** The manifest has no search callback. Workspace symbols come from a separate provider interface, where all providers are awaited together, errors are caught one by one and duplicates are removed ([search.ts][vsc-symbols]).
- **Hiding.** A `commandPalette` menu item with a `when` clause ([contribution points][vsc-contrib]). The palette lists only commands whose clauses pass ([menuService.ts][vsc-menu]).
- **Order and limits.** Recently used first, then suggested commands, then by name. Commands found only by similarity come last, and at most five of them ([commandsQuickAccess.ts][vsc-platform]). Two commands with the same label both show their ID.
- **Slow or failing.** The palette waits for extensions to register, or 800 ms, once ([contrib commandsQuickAccess.ts][vsc-contribqa]). A command that throws shows an error dialog ([commandsQuickAccess.ts][vsc-platform]).
- **Changed later.** Extensions had to repeat each command as an `onCommand` activation event. Since 1.74 they don't ([activation events][vsc-activation]). Inference: one declaration should be enough, and the host should derive the rest.

### Raycast

The app is closed source, so this covers what the public docs say.

- **Declares.** `commands: [{ name, title, subtitle, keywords, mode }]` in the manifest. `mode` is `view`, `no-view` or `menu-bar`, and `name` maps to a source file ([manifest][ray-manifest]).
- **Runs code.** Yes, the command's file runs when launched ([lifecycle][ray-lifecycle]).
- **Records.** They live inside a command. Its `List` either lets Raycast filter, or takes `onSearchTextChange` and can throttle it ([List][ray-list]). The docs name commands and widgets as what extensions show in root search, and describe no way to add records there ([terminology][ray-terms]).
- **Fallback.** A user can pick a command to run with the typed text when root search finds nothing ([lifecycle][ray-lifecycle]).
- **Hiding.** Commands can ship with `disabledByDefault` ([manifest][ray-manifest]). It was added so that specialised commands don't overwhelm root search ([changelog][ray-changelog]).
- **Slow or failing.** Extensions run in separate V8 isolates with limited memory ([security][ray-security]). A failed background run puts a warning on the command in root search ([background refresh][ray-background]).
- **Changed later.** Version 2.10 (October 2026) let extensions offer items by search text, but in the AI composer's `@` menu, where each search gets its own row. Version 2.16 (December 2026) added widgets to root search ([changelog][ray-changelog], [composer mentions][ray-mentions]).

### Kibana

- **Declares.** `registerResultProvider({ id, find(params, options, context), getSearchableTypes })`, on the server or in the browser. A repeated ID throws ([README][kib-readme], [server service][kib-server]).
- **Runs code.** The provider runs on each search. A result is data with an ID, title, type, URL and score, and no callback ([types.ts][kib-types]).
- **Records.** Prefer the server. The browser merges its own providers with one HTTP call for the server's ([README][kib-readme], [browser service][kib-client]).
- **Hiding.** The server gives each provider a client and capabilities for the current request ([context.ts][kib-context]). The search route itself opts out of authorization, so the providers carry that duty ([find.ts][kib-route]). Pages use `visibleIn: ["globalSearch"]` ([get_app_results.ts][kib-apps]).
- **Order and limits.** Each provider scores its own results from 1 to 100. The maximum is 40 per provider ([types.ts][kib-types], [constants.ts][kib-constants]). The dialog sorts all of them by score ([use_search_state.ts][kib-state]). The design document says central scoring isn't possible across sources ([RFC 0011][kib-rfc]).
- **Slow or failing.** After 30 seconds by default, remaining providers are abandoned ([config.ts][kib-config]). An error becomes an empty result ([server service][kib-server]). Results from browser providers appear as they arrive, but server results come in one batch once all server providers finish ([fetch_server_results.ts][kib-fetch]).
- **Changed later.**
  - Saved objects appeared without the needed view permission, and a filter was added ([#78106][kib-78106], for the report in [#78008][kib-78008]).
  - An error in one provider broke the whole stream, so some non-administrators saw no results. Errors are now caught per provider ([#111093][kib-111093]).
  - Search-only page links in `meta.searchDeepLinks` became general `deepLinks`, meant for navigation too ([#100129][kib-100129]).
  - One visible or hidden status for links was deprecated as too coarse, in favour of naming the places, search included ([#176383][kib-176383]).
  - The RFC lists registration on two sides as a drawback: it makes the API more complex, and browser results are missing on the server ([RFC 0011][kib-rfc]). The README still lists the second as a limitation.

### Grafana

- **Declares.** `new AppPlugin().addLink({ targets, title, description, path | onClick, configure, category })` ([UI extensions reference][gra-ref], current). The palette is one target among many ([extension points][gra-points], current).
- **Runs code.** `path` links, `onClick` runs code ([useExtensionActions.ts][gra-actions]).
- **Records.** Not supported. A Grafana issue from January 2024 asks for async results and is still open. In April 2026 a plugin author described registering static links because they can't search their service list ([#81095][gra-81095]).
- **Hiding.** `configure()` returns `undefined`. It must be synchronous, and a promise or an exception hides the link ([utils.tsx][gra-utils]). The palette passes it an empty context ([useExtensionActions.ts][gra-actions]), so a plugin must find out the user's permissions itself.
- **Order and limits.** Extensions have priority 2, below core actions and above found dashboards. A comment explains that late results sit at the bottom so that the list doesn't jump ([values.ts][gra-values]). The final order adds text match to priority ([useMatches.ts][gra-matches]).
- **Slow or failing.** No links are returned until the plugins that extend the palette have loaded ([validateExtensionPoint.ts][gra-validate]).
- **Changed later.**
  - The limit per plugin rose from 3 in July 2025 ([#108174][gra-108174]), and from 40 to 80 in November 2025 ([#114573][gra-114573]), because plugins needed more links.
  - Links that set only a `path` failed twice. First the path went to the wrong field ([#108162][gra-108162]). Later every link got a callback, which blocked navigation ([#136968][gra-136968]).
  - `getPluginExtensions()`, which returned links and components together, was removed in version 12 for separate hooks ([deprecated API][gra-deprecated], current).

### WordPress

- **Declares.** `useCommand({ name, label, icon, category, keywords, callback })` for fixed commands, and `useCommandLoader({ name, hook })` for searches ([README][wp-readme]).
- **Runs code.** Yes, always a callback, even to navigate.
- **Records.** The hook gets `{ search }` and returns `{ commands, isLoading }` ([README][wp-readme]). Core's own loader waits 250 ms after typing and asks for 10 records ([site-editor-navigation-commands.ts][wp-site]).
- **Hiding.** Since 6.9 the server turns the admin menu into commands, skipping entries whose capability the user lacks ([script-loader.php][wp-menu]). Plugin commands use `disabled` or return nothing.
- **Order and limits.** No limit per plugin or overall in the menu component ([command-menu.tsx][wp-menu-ui]). A command registered under a used name replaces it ([reducer.ts][wp-reducer]).
- **Slow or failing.** Each loader renders on its own, so others show first. "No results" waits for all loaders. The component has no error boundary and no timeout ([command-menu.tsx][wp-menu-ui]).
- **Changed later.**
  - An issue proposed error boundaries, because a loader that breaks can crash the editor. Its author closed it in October 2025 as not high priority ([#58939][wp-58939]).
  - Commands gained a category label in 2026 so that people can tell them apart ([#75669][wp-75669]), then a recently used section ([#75691][wp-75691]).
  - A December 2026 issue reports over 20 mixed results for "product" on a WooCommerce site, and proposes scoped search. It is still being discussed ([#88781][wp-88781]).

### Medusa

The closest match to Def9: a modular TypeScript backend with a React admin.

- **Declares.** In `src/admin/search-entities.tsx`, `defineSearchEntity("brand", { groupLabel, shortcut, transform })`. The build collects these files. On the server, `defineSearchIndex()` says which fields to search ([admin search guide][med-guide]).
- **Runs code.** Only `transform()`, which turns a record into `{ id, title, subtitle, to }`. Commands with callbacks stay built in, as the source notes ([search-entities.ts][med-registry], [hooks.tsx][med-shortcuts]).
- **Records.** One request to `/admin/search` covers every entity. It uses a search index if there is one, and otherwise a plain query for the built-in entities ([route.ts][med-route], [fallback-search.ts][med-fallback]).
- **Hiding.** With role-based access installed, the server silently drops entities the user can't read ([route.ts][med-route]). A plugin's page shortcut has no permission field, although built-in shortcuts do ([hooks.tsx][med-shortcuts]). Inference: such a shortcut shows to people who can't open the page.
- **Order and limits.** Groups are never merged, because scores only compare within one index ([route.ts][med-route]). The dialog starts with 3 results per group and a way to see more ([constants.ts][med-constants], [search.tsx][med-search]).
- **Slow or failing.** The dialog waits 300 ms after typing and shows a loader ([use-search-results.tsx][med-results]). The route has no handling per entity, so inference: one failing query fails the request.
- **Changed later.**
  - Search first sent one request per entity from the browser. In August 2026 it moved to one endpoint ([#16358][med-16358]), then became configurable ([#16414][med-16414]).
  - A contributor showed that with role-based access on, a limited admin refused by the customers list could still get customer emails through search ([#17569][med-17569]). That pull request was closed, and the filter arrived with the wider access work ([#15620][med-15620]), released in 2.22.3 ([changelog][med-changelog]).
  - Once any index exists, "All" searches only indexed entities, so orders and customers disappear. The issue is open ([#17226][med-17226]), and the source read still behaves that way ([route.ts][med-route]).
  - Entities were renamed after the server's names ([#16587][med-16587]). Two lists had to agree, one in the browser and one on the server.

## Products without one

- **Payload.** The v4 beta has a palette that lists collections and globals, using the same visibility rule as the sidebar so that the two can't drift apart ([#16798][pay-16798]). Its action type allows only those two kinds, and a comment says custom providers will come later ([types.ts][pay-types], [buildActions.ts][pay-actions]). An open proposal has plugins declare `{ label, slug, handler }`, with the handler on the server ([RFC][pay-rfc]). The separate search plugin copies documents into a `search` collection with a priority per collection. It targets search in your own site ([docs][pay-search]).
- **Sanity.** Global search covers documents. A plugin's `search` options are partial indexing and strategy, not entries ([types.ts][san-types]). A plugin can replace the navbar component, which is marked beta ([studio types][san-studio]).
- **Strapi.** Plugins can add menu links, settings links and components in set places. The app class has no method for search or commands ([StrapiApp.tsx][str-app]), and no source file is named for a palette or global search.
- **Directus.** The extension types are interface, display, layout, module, panel, theme, rich text, hook, endpoint, operation and bundle ([extensions.ts][dir-types]). No source file is named for a palette or global search. A module can decide at registration whether a user gets it, with `preRegisterCheck` ([modules.ts][dir-modules]).

## Patterns that recur

1. **The page list comes from navigation.** Kibana, WordPress and Payload do this, so plugin authors get search without extra work.
2. **Fixed entries are data.** The host can list, translate, filter and check them before it loads plugin code. VS Code and Raycast rely on this.
3. **Records stay apart from fixed entries.** They have their own interface or their own screen, because they are slow, need the server and need access checks.
4. **The host owns the time limit, result limit and error handling.** Where it doesn't, as in WordPress, each plugin must, and one can break the rest.
5. **Results are grouped or labelled by source.** Medusa groups. WordPress added labels later. VS Code prefixes the category.
6. **Recent use ranks first.** VS Code and WordPress both do it. It needs an ID that stays the same.

## Trade-offs

| Choice                            | Gains                                                                | Costs                                                                                                            |
| --------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Link-only entries                 | Safe, testable, open in a new tab, and access is checked on the page | "Do it now" actions need a page or an address that opens the form                                                |
| Callback entries                  | Can do anything                                                      | Plugin code must load, confirmations are easy to skip, and links have broken when treated as callbacks (Grafana) |
| Provider function                 | Any source, any logic                                                | Each author repeats debouncing, limits, errors and permissions                                                   |
| Named list operation plus mapping | Permissions, validation and scope come from the operation            | Only what the operation can search. One request per source unless the server combines them                       |
| One server search route           | One request and one place for limits                                 | A second path to the data that must repeat every access check. This is where Medusa leaked                       |
| One ranked list                   | Best match first, in theory                                          | Scores from different sources don't compare                                                                      |
| Groups by source                  | Predictable, nothing jumps between groups                            | The best match may sit lower down                                                                                |

## What suits Def9

The facts here come from the repository. The rest is inference, for the developer to weigh.

**Facts**

- Nav items already carry `requires`, `staffOnly` and `inTenant`, checked against the module's contract ([define-admin.ts][def-admin]). One function, `visibleTo()`, applies them ([navigation.ts][def-nav]).
- Every operation checks its own permission, whatever the admin shows ([admin docs][def-docs]).
- Generated `list` operations have no filters. A module declares its own paginated query for that ([contract docs][def-contract]). Billing's customer list already takes `search` ([customers.ts][def-billing]).
- An inline widget that fails disappears and logs its error ([module-view.tsx][def-view]).
- Every delete or remove must ask first in `ConfirmDialog` ([admin docs][def-docs]).

**What the evidence favours**

- **Pages:** derive them from nav through `visibleTo()`, as Payload does with its shared rule. Add optional `keywords`.
- **Actions:** declare `{ label, to, keywords, requires, staffOnly, inTenant }`, like nav items. Links cover most cases, since Def9 creates records at `/new`. If code is allowed later, make it a separate kind loaded when chosen, not an optional field on links.
- **Records:** let a module name a query from its contract and map a record to a title, subtitle and path. Take `requires` and `inTenant` from the operation, as `resources` does now. Calling the existing operation avoids a second access path, which is what failed in Kibana and Medusa.
- **Order:** pages and actions first, matched in the browser. Then one group per record source, in install order, with a small limit and a link to the module's full list. That avoids comparing scores and stops late results from moving the first ones.
- **Failure:** give each source its own error handling and time limit. Show a quiet note rather than hiding the failure, so that "no results" stays true. Cancel old requests as the person types.
- **Install-time checks:** fail on duplicate IDs, unknown paths and undeclared permissions, as `defineAdmin()` does for nav.

**Costs to accept**

- One request per source for each search. Few sources make this cheap. Many would push towards a server route, which must then run each operation with its normal checks.
- Modules need a query that accepts search text. Generated resources can't offer record search until `list` gains one.

**Questions for the developer**

- Are actions links only, or can they run code?
- Does each source send its own request, or does the server combine them?
- Is order fixed by install order, or can a module or app set it?
- Can an app hide or reorder a module's entries? Medusa allows overrides, and WordPress plugins do it by re-registering names.

## Not verified

- Nothing was run. Behaviour comes from reading source and docs.
- Raycast's root search ranking, and what happens when a command is slow to start. Its app isn't open source, and the public docs read don't say.
- Whether any Kibana plugin outside its own providers registers one. Only the search plugins were searched.
- WordPress' final order. Its README says commands for the current context come above the rest, but the results component renders them after. The `cmdk` library then reorders by match, and that wasn't tested.
- How many Medusa releases had the access gap. The report covers the case where role-based access was switched on.
- When Payload v4 or its custom actions will ship. The version read was 4.0.0-beta.15.
- That Strapi and Directus have no such feature is based on file names and their extension interfaces in the public repositories. Paid or hosted features weren't checked.
- Grafana's reason for the first limit of 3, and whether 80 has caused crowding.

[vsc-contrib]: https://github.com/microsoft/vscode-docs/blob/98fd20ed40dfda56a143a4f10fa7f244e70ad07a/api/references/contribution-points.md#contributescommands
[vsc-activation]: https://github.com/microsoft/vscode-docs/blob/98fd20ed40dfda56a143a4f10fa7f244e70ad07a/api/references/activation-events.md#oncommand
[vsc-symbols]: https://github.com/microsoft/vscode/blob/002aecd5bc3f324bce031159354771df65489185/src/vs/workbench/contrib/search/common/search.ts#L89
[vsc-menu]: https://github.com/microsoft/vscode/blob/002aecd5bc3f324bce031159354771df65489185/src/vs/platform/actions/common/menuService.ts#L422
[vsc-platform]: https://github.com/microsoft/vscode/blob/002aecd5bc3f324bce031159354771df65489185/src/vs/platform/quickinput/browser/commandsQuickAccess.ts
[vsc-contribqa]: https://github.com/microsoft/vscode/blob/002aecd5bc3f324bce031159354771df65489185/src/vs/workbench/contrib/quickaccess/browser/commandsQuickAccess.ts#L91
[ray-manifest]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/information/manifest.md
[ray-lifecycle]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/information/lifecycle/README.md
[ray-list]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/api-reference/user-interface/list.md
[ray-terms]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/information/terminology.md
[ray-security]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/information/security.md
[ray-background]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/information/lifecycle/background-refresh.md
[ray-changelog]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/changelog.md
[ray-mentions]: https://github.com/raycast/extensions/blob/e1db22670429e275c3fa7e0d25cd92f0d2be7d36/docs/api-reference/tool.md#composer-mentions
[kib-readme]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/README.md
[kib-server]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/server/services/search_service.ts
[kib-client]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/public/services/search_service.ts
[kib-types]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/common/types.ts
[kib-constants]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/common/constants.ts
[kib-context]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/server/services/context.ts
[kib-route]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/server/routes/find.ts
[kib-config]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/server/config.ts
[kib-fetch]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/shared/global_search/public/services/fetch_server_results.ts
[kib-apps]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/private/global_search_providers/public/providers/get_app_results.ts
[kib-state]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/x-pack/platform/plugins/private/global_search_bar/public/hooks/use_search_state.ts
[kib-rfc]: https://github.com/elastic/kibana/blob/eb0fc4aeaf8a38ecb443cf318bb1d5c20efee8b1/legacy_rfcs/text/0011_global_search.md
[kib-78106]: https://github.com/elastic/kibana/pull/78106
[kib-78008]: https://github.com/elastic/kibana/issues/78008
[kib-111093]: https://github.com/elastic/kibana/pull/111093
[kib-100129]: https://github.com/elastic/kibana/pull/100129
[kib-176383]: https://github.com/elastic/kibana/pull/176383
[gra-ref]: https://grafana.com/developers/plugin-tools/reference/ui-extensions-reference/ui-extensions#addlink
[gra-points]: https://grafana.com/developers/plugin-tools/reference/ui-extensions-reference/extension-points
[gra-deprecated]: https://grafana.com/developers/plugin-tools/reference/ui-extensions-reference/extensions-api-deprecated
[gra-actions]: https://github.com/grafana/grafana/blob/e313f7d2821e3003a0c60b47c22b3c1db562b63f/public/app/features/commandPalette/actions/useExtensionActions.ts
[gra-values]: https://github.com/grafana/grafana/blob/e313f7d2821e3003a0c60b47c22b3c1db562b63f/public/app/features/commandPalette/values.ts
[gra-matches]: https://github.com/grafana/grafana/blob/e313f7d2821e3003a0c60b47c22b3c1db562b63f/public/app/features/commandPalette/useMatches.ts
[gra-utils]: https://github.com/grafana/grafana/blob/e313f7d2821e3003a0c60b47c22b3c1db562b63f/public/app/features/plugins/extensions/utils.tsx#L402
[gra-validate]: https://github.com/grafana/grafana/blob/e313f7d2821e3003a0c60b47c22b3c1db562b63f/public/app/features/plugins/extensions/validateExtensionPoint.ts
[gra-81095]: https://github.com/grafana/grafana/issues/81095
[gra-108174]: https://github.com/grafana/grafana/pull/108174
[gra-114573]: https://github.com/grafana/grafana/pull/114573
[gra-108162]: https://github.com/grafana/grafana/pull/108162
[gra-136968]: https://github.com/grafana/grafana/pull/136968
[wp-readme]: https://github.com/WordPress/gutenberg/blob/31e97f4a57c857c8a8cf94478210893330952e08/packages/commands/README.md
[wp-menu-ui]: https://github.com/WordPress/gutenberg/blob/31e97f4a57c857c8a8cf94478210893330952e08/packages/commands/src/components/command-menu.tsx
[wp-reducer]: https://github.com/WordPress/gutenberg/blob/31e97f4a57c857c8a8cf94478210893330952e08/packages/commands/src/store/reducer.ts
[wp-site]: https://github.com/WordPress/gutenberg/blob/31e97f4a57c857c8a8cf94478210893330952e08/packages/core-commands/src/site-editor-navigation-commands.ts
[wp-menu]: https://github.com/WordPress/wordpress-develop/blob/0594a002e28c8856fe30992a985676e819aa9757/src/wp-includes/script-loader.php#L3853
[wp-58939]: https://github.com/WordPress/gutenberg/issues/58939
[wp-75669]: https://github.com/WordPress/gutenberg/pull/75669
[wp-75691]: https://github.com/WordPress/gutenberg/pull/75691
[wp-88781]: https://github.com/WordPress/gutenberg/issues/88781
[med-guide]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/www/apps/resources/app/infrastructure-modules/search/admin-search/page.mdx
[med-registry]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/admin/dashboard/src/lib/search/search-entities.ts
[med-shortcuts]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/admin/dashboard/src/providers/keybind-provider/hooks.tsx#L102
[med-constants]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/admin/dashboard/src/components/search/constants.ts
[med-search]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/admin/dashboard/src/components/search/search.tsx
[med-results]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/admin/dashboard/src/components/search/use-search-results.tsx
[med-route]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/medusa/src/api/admin/search/route.ts
[med-fallback]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/medusa/src/api/admin/search/fallback-search.ts
[med-changelog]: https://github.com/medusajs/medusa/blob/dcca4a82bf32861f5409223fdef81679062f1192/packages/medusa/CHANGELOG.md
[med-16358]: https://github.com/medusajs/medusa/pull/16358
[med-16414]: https://github.com/medusajs/medusa/pull/16414
[med-17569]: https://github.com/medusajs/medusa/pull/17569
[med-15620]: https://github.com/medusajs/medusa/pull/15620
[med-17226]: https://github.com/medusajs/medusa/issues/17226
[med-16587]: https://github.com/medusajs/medusa/pull/16587
[pay-16798]: https://github.com/payloadcms/payload/pull/16798
[pay-types]: https://github.com/payloadcms/payload/blob/c3bb921197a77055b2870b1f63206c935adb3893/packages/ui/src/elements/CommandPalette/types.ts
[pay-actions]: https://github.com/payloadcms/payload/blob/c3bb921197a77055b2870b1f63206c935adb3893/packages/ui/src/elements/CommandPalette/buildActions.ts
[pay-rfc]: https://github.com/payloadcms/payload/discussions/16830
[pay-search]: https://github.com/payloadcms/payload/blob/c3bb921197a77055b2870b1f63206c935adb3893/docs/plugins/search.mdx
[san-types]: https://github.com/sanity-io/sanity/blob/ed18c1c3c1c18c1558ffcba147373c7defe8fc37/packages/sanity/src/core/config/types.ts#L682
[san-studio]: https://github.com/sanity-io/sanity/blob/ed18c1c3c1c18c1558ffcba147373c7defe8fc37/packages/sanity/src/core/config/studio/types.ts
[str-app]: https://github.com/strapi/strapi/blob/1a59d480d3fb8a2a5fcd34f25f4d7f0893eb3f43/packages/core/admin/admin/src/StrapiApp.tsx
[dir-types]: https://github.com/directus/directus/blob/7ef25318fc81c6d713b03e8ba2cc78ee1989facf/packages/constants/src/extensions.ts
[dir-modules]: https://github.com/directus/directus/blob/7ef25318fc81c6d713b03e8ba2cc78ee1989facf/packages/types/src/extensions/modules.ts
[def-admin]: ../../../packages/admin-kit/src/define-admin.ts
[def-nav]: ../../../packages/modules/admin/src/app/navigation/navigation.ts
[def-view]: ../../../packages/modules/admin/src/app/modules/module-view.tsx
[def-docs]: ../../../docs/def9/admin.md
[def-contract]: ../../../docs/def9/contract.md
[def-billing]: ../../../packages/modules/billing/src/contract/customers.ts
