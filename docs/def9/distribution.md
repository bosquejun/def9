# Distribution: install by default, eject to own

Installing Def9, adding modules and what `def9 init` changes are covered on the documentation site, in [Install](../../apps/docs/content/docs/%28guide%29/install.mdx) and [Add to an existing project](../../apps/docs/content/docs/%28guide%29/existing-project.mdx). These notes cover how it works and what's left.

## Commands

- `def9 check` runs the app's `build:source`, loads the compiled config with its environment, validates module declarations, and loads each module's handlers to name operations that have none. Handlers from a `setup` hook or a custom `src/server.ts` wait for startup. It does not start providers, apply migrations or inspect database drift. Use `def9 migrate status` for the database.
- `def9 describe` does the same checks, except for handlers, and emits versioned JSON on stdout with module IDs, admin and migration flags, operation names, features, descriptions, operation kinds, access requirements, tenancy and pagination. Build output and configuration logs go to stderr. Only inspect trusted projects since both commands execute project code.
- `def9 add` supports auth, organizations, billing, plan-limits and admin, reuses default imports, and preserves existing calls and options. It expects a direct `export default defineConfig({ modules: [...] })` with explicit calls. For computed lists install and register manually.
- `def9 upgrade` moves every official package to one version. It changes `package.json` in one go, and unlocks only Def9's entries in npm's lockfile, because npm refuses to move packages that are each other's peers.
- `def9 check`, `build` and `develop` stop when the packages don't work together or an app has two copies of one. The list of packages is in [versions.ts](../../apps/cli/src/versions.ts).
- `def9 create` and `def9 init` add a marked block to `AGENTS.md`. They never edit a `CLAUDE.md`, and print the import line to add when it doesn't have one. The text is [templates/agents.md](../../apps/cli/templates/agents.md). `def9 upgrade` runs the version it replaces, so it reads the text from the CLI it just installed. Keep to the `{{docs}}` and `{{def9}}` placeholders, which older versions know how to fill in.
- If the config exists but doesn't import `@def9/auth`, `def9 init` says what to add instead of editing it.

The separate `npm create def9` bootstrap package is pending. Source ejection and upstream diffs are deferred.

## Try unreleased packages

Serve this checkout's packages as a registry on your own computer:

```sh
bun run registry
```

It prints the variables to set in another terminal, so the site's install guide works as written. It listens only on this computer, and other packages come from npm.

## Test an npm installation locally

```sh
bun run check:install
```

This follows the site's install guide and tutorial with npm in temporary projects outside the checkout, including every `npm`, `npx` and `curl` command they show. It also covers restarting in development, adding modules to a running app, stopping with Ctrl+C, inspection, builds and database upgrades, and signs the original account in after the upgrade. It starts the local registry itself. Pass the URL of another registry on 127.0.0.1 to `scripts/check-npm-install.mjs` to use that one. This command installs packages and runs their scripts.

CI runs it on Linux and Windows for every change, on the code in the commit. macOS joins them on Mondays, because GitHub often has no Mac free, and a release doesn't wait for that run. So run it on a Mac yourself before a change that could behave differently there, such as a new package with native files. On Windows it types the commands into the PowerShell that comes with the system, sends the install guide's PowerShell requests, and runs the other pages' `curl` commands in Git Bash. When a page's request differs between shells, show both with `tab="macOS or Linux"` and `tab="Windows"` on the code blocks, and the check runs the right one.

Downloads from npm are kept in `node_modules/.cache/def9-npm`. Once the packages are built, a run takes a minute or two.

The CLI uses React for its terminal interface. In the headless project, npm 11 retained React through auth's optional peer with `--omit=dev` alone. After building, `npm ci --omit=dev --omit=optional` installed the tested Fastify and SQLite server without React. Check whether your own dependencies need optional packages before using these flags. An app with admin has different dependencies.

See the [local installation log](../milestones/npm-install.md) for versions and limitations.

## Docs inside the core

`@def9/core` ships the documentation site's Markdown in `docs`, so an app has the docs of its own version. The site builds from the packages, so the copy can't be part of the core's build. [core-docs.mjs](../../scripts/core-docs.mjs) makes it when `scripts/packages.mjs` packs the core, after `bun run build` has built both. Releases, the local registry and the package checks all pack that way.

It finds the pages through the site's `llms.txt`, turns links between pages into relative ones, and stops if a link leads nowhere. The copy is in `packages/def9/docs`, which Git ignores. It adds about 370 KB to the installed package and 45 KB to the download. `check-agent-docs.mjs` follows an app's `AGENTS.md` to every page, in both package checks.

## Versions and changelogs

[Changesets](https://github.com/changesets/changesets) keeps versions and writes a `CHANGELOG.md` for each package. Every package an app installs shares one version, because `def9 init` and `def9 add` install packages at the CLI's own version. The apps and test workspaces are never released. See the [config](../../.changeset/config.json).

In a change that users will notice, run `bun run changeset`, choose the packages and the size of the change, and describe it for them. Commit the file it adds to `.changeset`. Before 1.0, choose:

- **minor** when an app may need changes, such as 0.1 to 0.2
- **patch** for everything else, such as 0.1.0 to 0.1.1

Run `bun run changeset status` to see what is waiting.

## Releases

The [release workflow](../../.github/workflows/release.yml) runs after every push to `main`, and when CI finishes there or on the release pull request. Each run looks at everything that is left to do, so it makes up for one that failed or never started.

1. While changesets are waiting, it keeps a pull request named after the next version up to date, about a minute behind `main`. The pull request raises the versions, writes the changelogs and shows the release notes.
2. Merging it publishes what it showed, as soon as CI has passed on it. The workflow packs the packages with Bun, publishes them, and creates one GitHub release with the notes from every changelog.
3. A change that reached `main` after the pull request was updated isn't in that version. The workflow proposes it for the next one, once this one is out.

A release doesn't wait for CI to pass on `main` again. That run checks the same files, unless something else was merged in between, and then it can fail over a change that isn't in the release, or be cancelled by the next push. The workflow used to wait for it, and 0.1.3, 0.1.6, 0.2.0 and 0.3.0 were merged but never published.

A merged version holds back the next one until it's published. When it can't be, the run fails and says why:

- **CI didn't pass on the release.** Run it again on the release pull request. If it can't pass, revert that pull request with its Revert button. Its changesets come back, and the workflow proposes them again.
- **Publishing stopped partway.** Run the failed job again. It skips what npm already has.
- **GitHub refused to create the release.** Workflows can't tag a commit once `main` has newer workflow files. By then npm has the packages, so check out the commit that the error names and run `node scripts/release.mjs` yourself, which only creates the release. Your `gh` login needs the `workflow` scope.

npm's provenance names the commit that `main` was at when the run started, which can be newer than the one with the release's tag.

To see what the workflow would do next, run `git fetch --tags` and `node scripts/release.mjs --plan` on `main`. [release-plan.mjs](../../scripts/release-plan.mjs) makes the decision, and `node --test scripts/release-plan.test.mjs` replays the lost versions without GitHub.

The `prod` environment on GitHub holds the `NPM_TOKEN` secret, which must be able to publish `@def9/*`. The repository also needs the Actions setting that lets workflows create pull requests.

The `RELEASE_PR_TOKEN` repository secret opens and updates the release pull request. GitHub makes CI wait for approval when a workflow does that with its built-in token. Use a fine-grained personal access token limited to this repository, with read and write access to Contents and Pull requests. Without the secret, the release still works, but someone must approve CI on each update. If the token expires, the step that updates the pull request fails until you replace it.

## The directory of packages

[directory.yml](../../.github/workflows/directory.yml) looks on npm every Tuesday for packages with a Def9 keyword, and opens a pull request with a file for each in [directory/](../../directory/README.md). It uses `RELEASE_PR_TOKEN` too. To see what it would find, run `bun run --filter @def9/docs-site discover`, which writes the files here.

[refresh-site.yml](../../.github/workflows/refresh-site.yml) rebuilds def9.dev every day, for the newest versions and downloads. It needs a deploy hook for `main` from the docs project on Vercel, in the `DOCS_DEPLOY_HOOK` repository secret. Without it, those are as old as the last deploy.

To rehearse a release, run `bun run version-packages`, `bun run build` and `node scripts/release.mjs --dry-run` in a separate clone. Never use `changeset publish` or `npm publish` in a package's folder: both send `workspace:` and `catalog:` ranges to npm unchanged.

## Modules ship whole

- **Migrations** live inside the module package and come along when it's ejected.
- **Subpath exports** (`./contract`, `./server`, `./client`) keep headless installs free of UI code.
- **React is an optional peer dependency.**

## Module dependencies

List `@def9/core` as a peer dependency, so the app supplies the only copy. Errors and models from a second copy aren't recognized. Between Def9 packages use `workspace:^`, which accepts the same version or a later fix in its series.

Document each required provider and peer. Organizations requires authentication and currently imports the auth contract in its admin. Keep the module’s business logic independent of other modules. Local features can use the same contract and lazy loaders as packages.
