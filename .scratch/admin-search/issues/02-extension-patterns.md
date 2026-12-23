# How other tools let extensions add to their search

Type: research
Status: resolved

## Question

How do extensible products let a plugin add entries to a command palette or global search? Cover developer tools such as VS Code and Raycast, and admin products such as Strapi, Directus, Sanity, Payload, Medusa or Kibana, choosing those with public docs or source.

For each, record what a plugin declares, whether it can run code or only link, how it supplies records from a server, how permissions hide entries, how results from several plugins are ordered and limited, and what happens when one is slow or fails. Note what their maintainers later changed or regretted.

## Answer

Of ten products studied, most use one of two shapes: declared entries with a title, keywords and a link or callback, or a provider that gets the search text and returns records. Medusa is closest to Def9: a plugin declares an entity and how to show it, and one server route searches.

- **Permissions are where search has failed.** Kibana and Medusa each returned records people couldn't otherwise see. Both now filter on the server.
- **Relevance doesn't compare across sources.** Medusa shows one group per entity instead of merging them.
- **The host should own limits, timeouts and errors.** In Kibana, one failing provider broke everyone's results.
- **Links and actions that run code are safer kept apart.** Grafana broke its plain links twice, once by giving every link a callback.
- Strapi and Directus have no palette to extend, and Sanity's search takes no plugin entries.

What this suggests for Def9, still to be decided: declare actions as data, have record search name an existing contract query so its permission checks still apply, and show one group per source with its own limit and error handling. Generated `list` operations have no filters, so generated screens can't offer record search yet.

This comes from reading docs and source. Nothing was run, and Raycast's ranking isn't public.

Full findings and sources: [How other tools let extensions add to their search](https://github.com/bosquejun/def9/blob/research/admin-search-extension-patterns/.scratch/admin-search/research/02-extension-patterns.md).
