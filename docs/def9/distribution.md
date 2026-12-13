# Distribution: install by default, eject to own

Modules are installed as npm packages by default, and any of them can be ejected into the project as source code. A module works identically from `node_modules/` or from `modules/`, and the core can't tell the difference.

|  | Install (default) | Eject |
| --- | --- | --- |
| Command | `npx def9 add billing` | `npx def9 eject billing` |
| Where it lives | npm package, registered in config | source copied into `modules/billing` |
| Updates and security fixes | `npm update`, then `def9 migrate` | merged by hand, helped by `npx def9 diff billing` |
| Customization | handler and UI overrides, slots, extension points | anything |
| Best for | `auth`, `billing` and other security-sensitive modules | heavy changes that extension points can't cover |

## Modules ship whole

- **Migrations** live inside the module package and come along when it's ejected.
- **Subpath exports** (`./contract`, `./server`, `./client`) keep headless installs free of UI code.
- **React is an optional peer dependency.**

## No dependencies between modules

Every module installs and works alone. `def9 add billing` never pulls in `auth`. To use two modules together, install both and declare a link between them in the app's config. See [composition.md](composition.md).

Features you write yourself are modules too: they live in `modules/`, each with its own migrations, and follow the same rules.

## Compatibility

Each module declares the core version range it supports through `peerDependencies`, checked at startup.
