# Distribution: install by default, eject to own

## Available in this checkout

Build the workspace, then use the CLI from an app directory. `init` needs a registry containing the packages. `build`, `develop` and `migrate` operate on the local app.

- `def9 check` runs the app's `build:source`, loads the compiled config with its environment, and validates module declarations. It does not start providers, apply migrations, verify handlers or inspect database drift. Use `def9 migrate status` for the database.
- `def9 describe` does the same checks and emits versioned JSON on stdout with module IDs, admin and migration flags, operation names, features, descriptions, operation kinds, access requirements, tenancy and pagination. Build output and configuration logs go to stderr. Only inspect trusted projects since both commands execute project code.

## Planned installation workflow

With a development registry, `def9 create my-app` initializes a new directory. Use `def9 init` for an existing ES module project. The separate `npm create def9` bootstrap package is pending.

Run `def9 add organizations` or `def9 add admin` after init. The command supports auth, organizations and admin, reuses default imports, and preserves existing calls and options. It expects a direct `export default defineConfig({ modules: [...] })` with explicit calls. For computed lists install and register manually. Run `def9 check` after changes. Source ejection and upstream diffs are deferred.

## Add Def9 to a project

Run `def9 init` from the project's root, next to its `package.json`:

```bash
npx @def9/cli init
```

The packages aren't published yet, so this only works with a registry that has them.

- **It installs** `def9`, `@def9/auth`, `@def9/fastify`, `@def9/sqlite` and their peers, plus `@def9/cli` and TypeScript for development. It uses the package manager the project already uses, from `packageManager` or the lockfile. Packages already in `package.json` stay as they are.
- **It creates `src/def9.config.ts`** with Fastify, SQLite and `auth()`.
- **It adds scripts** for `dev`, `build`, `build:source` and `start`, unless the project has its own.
- **It creates `tsconfig.json`**, or `tsconfig.def9.json` when the project already has one.
- **It adds** `node_modules`, `dist`, `.data` and `.env` to `.gitignore`. `.data` holds the database, with its password hashes.

Running it again keeps every file and script that exists. If the config is there but doesn't import `@def9/auth`, `init` says what to add instead of editing it.

The project must be an ES module, with `"type": "module"` in `package.json`. `def9 build` writes to `dist`, so point another build tool, such as Vite, at a different folder.

## Modules ship whole

- **Migrations** live inside the module package and come along when it's ejected.
- **Subpath exports** (`./contract`, `./server`, `./client`) keep headless installs free of UI code.
- **React is an optional peer dependency.**

## Module dependencies

Document each required provider and peer. Organizations requires authentication and currently imports the auth contract in its admin. Keep the module’s business logic independent of other modules. Local features can use the same contract and lazy loaders as packages.

Before publication, verify core version ranges and optional admin peers in a clean external install.
