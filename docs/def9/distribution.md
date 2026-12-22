# Distribution: install by default, eject to own

Installing Def9, adding modules and what `def9 init` changes are covered on the documentation site, in [Install](../../apps/docs/content/docs/%28guide%29/install.mdx) and [Add to an existing project](../../apps/docs/content/docs/%28guide%29/existing-project.mdx). These notes cover how it works and what's left.

## Commands

- `def9 check` runs the app's `build:source`, loads the compiled config with its environment, and validates module declarations. It does not start providers, apply migrations, verify handlers or inspect database drift. Use `def9 migrate status` for the database.
- `def9 describe` does the same checks and emits versioned JSON on stdout with module IDs, admin and migration flags, operation names, features, descriptions, operation kinds, access requirements, tenancy and pagination. Build output and configuration logs go to stderr. Only inspect trusted projects since both commands execute project code.
- `def9 add` supports auth, organizations and admin, reuses default imports, and preserves existing calls and options. It expects a direct `export default defineConfig({ modules: [...] })` with explicit calls. For computed lists install and register manually.
- `def9 upgrade` moves every official package to one version. It changes `package.json` in one go, and unlocks only Def9's entries in npm's lockfile, because npm refuses to move packages that are each other's peers.
- `def9 check`, `build` and `develop` stop when the packages don't work together or an app has two copies of one. The list of packages is in [versions.ts](../../apps/cli/src/versions.ts).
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

## Versions and changelogs

[Changesets](https://github.com/changesets/changesets) keeps versions and writes a `CHANGELOG.md` for each package. Every package an app installs shares one version, because `def9 init` and `def9 add` install packages at the CLI's own version. The apps and test workspaces are never released. See the [config](../../.changeset/config.json).

1. In a change that users will notice, run `bun run changeset`, choose the packages and the size of the bump, and describe the change for them. Commit the file it adds to `.changeset`.
2. To see what the next release holds, run `bun run changeset status`.
3. To prepare a release, run `bun run version-packages`. It raises the versions, writes the changelogs, removes the used changesets and updates `bun.lock`. Commit the result.

Nothing is published yet. The packages stay `private` until the npm organization and release workflow are ready. `changeset publish` would send `workspace:` and `catalog:` ranges to npm unchanged, so publish archives made with `bun pm pack`, as the [local registry](../../scripts/packages.mjs) does.

## Modules ship whole

- **Migrations** live inside the module package and come along when it's ejected.
- **Subpath exports** (`./contract`, `./server`, `./client`) keep headless installs free of UI code.
- **React is an optional peer dependency.**

## Module dependencies

List `def9` as a peer dependency, so the app supplies the only copy. Errors and models from a second copy aren't recognized. Between Def9 packages use `workspace:^`, which accepts the same version or a later fix in its series.

Document each required provider and peer. Organizations requires authentication and currently imports the auth contract in its admin. Keep the module’s business logic independent of other modules. Local features can use the same contract and lazy loaders as packages.

Before publication, verify core version ranges and optional admin peers in a clean external install.
