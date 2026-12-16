# Distribution: install by default, eject to own

Modules are installed as npm packages by default, and any of them can be ejected into the project as source code. A module works identically from `node_modules/` or from `modules/`, and the core can't tell the difference.

|  | Install (default) | Eject |
| --- | --- | --- |
| Command | `npx def9 add billing` | `npx def9 eject billing` |
| Where it lives | npm package, registered in config | source copied into `modules/billing` |
| Updates and security fixes | `npm update`, then `def9 migrate` | merged by hand, helped by `npx def9 diff billing` |
| Customization | handler and UI overrides, slots, extension points | anything |
| Best for | `auth`, `billing` and other security-sensitive modules | heavy changes that extension points can't cover |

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

## No dependencies between modules

Every module installs and works alone. `def9 add billing` never pulls in `auth`. To use two modules together, install both and declare a link between them in the app's config. See [composition.md](composition.md).

Features you write yourself are modules too: they live in `modules/`, each with its own migrations, and follow the same rules.

## Compatibility

Each module declares the core version range it supports through `peerDependencies`, checked at startup.
