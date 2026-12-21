# Distribution: install by default, eject to own

Installing Def9, adding modules and what `def9 init` changes are covered on the documentation site, in [Install](../../apps/docs/content/docs/%28guide%29/install.mdx) and [Add to an existing project](../../apps/docs/content/docs/%28guide%29/existing-project.mdx). These notes cover how it works and what's left.

## Commands

- `def9 check` runs the app's `build:source`, loads the compiled config with its environment, and validates module declarations. It does not start providers, apply migrations, verify handlers or inspect database drift. Use `def9 migrate status` for the database.
- `def9 describe` does the same checks and emits versioned JSON on stdout with module IDs, admin and migration flags, operation names, features, descriptions, operation kinds, access requirements, tenancy and pagination. Build output and configuration logs go to stderr. Only inspect trusted projects since both commands execute project code.
- `def9 add` supports auth, feedback, organizations and admin, reuses default imports, and preserves existing calls and options. It expects a direct `export default defineConfig({ modules: [...] })` with explicit calls. For computed lists install and register manually.
- If the config exists but doesn't import `@def9/auth`, `def9 init` says what to add instead of editing it.

The separate `npm create def9` bootstrap package is pending. Source ejection and upstream diffs are deferred.

## Try the packages before they're published

The packages aren't on npm. Serve this checkout's packages as a registry on your own computer:

```sh
bun run registry
```

It prints the variables to set in another terminal, so the site's install guide works as written. It listens only on this computer, and other packages come from npm.

## Test an npm installation locally

```sh
bun run check:install
```

This follows the site's install guide and tutorial with npm in temporary projects outside the checkout, including every `npm`, `npx` and `curl` command they show. It also covers restarting in development, inspection, builds and database upgrades, and signs the original account in after the upgrade. It starts the local registry itself. Pass the URL of another registry on 127.0.0.1 to `scripts/check-npm-install.mjs` to use that one. This command installs packages and runs their scripts.

Downloads from npm are kept in `node_modules/.cache/def9-npm`. The first run takes about 90 seconds, and later ones about 40.

The CLI uses React for its terminal interface. In the headless project, npm 11 retained React through auth's optional peer with `--omit=dev` alone. After building, `npm ci --omit=dev --omit=optional` installed the tested Fastify and SQLite server without React. Check whether your own dependencies need optional packages before using these flags. An app with admin has different dependencies.

See the [local installation log](../milestones/npm-install.md) for versions and limitations.

## Modules ship whole

- **Migrations** live inside the module package and come along when it's ejected.
- **Subpath exports** (`./contract`, `./server`, `./client`) keep headless installs free of UI code.
- **React is an optional peer dependency.**

## Module dependencies

Document each required provider and peer. Organizations requires authentication and currently imports the auth contract in its admin. Keep the module’s business logic independent of other modules. Local features can use the same contract and lazy loaders as packages.

Before publication, verify core version ranges and optional admin peers in a clean external install.
