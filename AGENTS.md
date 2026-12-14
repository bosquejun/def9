# Repository instructions

Use Zod schemas for Def9 definitions and data shapes wherever Zod can express them. Infer TypeScript types from those schemas. Every `define*` builder validates its arguments when called. Derive operation handler input and output types from the operation schemas and validate actual values when the handler runs.

Use `def9` for the core package and the `@def9/` scope for every other workspace package.

Keep `def9` transport-independent. The default REST adapter is `@def9/http`, which uses the core and owns HTTP routing and envelopes. Fastify is the first host framework and mounts the REST adapter through `@def9/fastify`.

Select the framework, shared database, and installed modules in `def9.config.ts`. Default-export `defineModule()` from the module’s root `index.ts` and `defineHandlers()` from `server/handlers.ts`. `createApp(config)` discovers compiled handlers under `dist/modules/` in the app’s working directory, applies root migrations before importing handlers, and owns provider shutdown.

The sample build runs `def9 generate-server` after TypeScript emits the application. Add `src/server.ts` for a custom entry. Otherwise Def9 writes the default entry to `dist/server.js`.

Follow the [REST API standards](docs/api-standards.md) for public URLs, resource names, HTTP methods, and response envelopes.

Keep database access and business logic in module services. Handlers delegate through `use()` and return the operation's result. Services use Def9’s `model()` to access Zod-typed data. Kysely belongs in the database adapter.

Use NanoID for Def9-generated identifiers. Derive the default collection route and model table from the module ID, with `identity.plural` for explicit collection names and `identity.singular` for explicit singleton names. Use `id` as the primary-key column for default models. A NanoID prefix is part of the stored ID value. Keep applied migration statements independent of mutable identity metadata.

When a change completes a Def9 v0.1 checklist item, update [the milestone tracker](docs/milestones/v0.1.md) in the same change. Check off the item after verifying its acceptance criteria and record the verification. Leave partially completed items open.
