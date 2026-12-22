<!-- def9:start - `def9 init` and `def9 upgrade` rewrite this block, so write your own notes outside it -->

## Def9

This app uses Def9, a TypeScript framework that is newer than most models' training data and still changes between versions. Don't write Def9 code from memory. First read the docs for the installed version:

- `{{docs}}/llms.txt` lists every page with a one-line summary. Open it by its path, because search tools often skip `node_modules`.
- `{{docs}}/waitlist.md` builds a complete module, file by file.
- If the folder is missing, install the app's packages.

Commands:

- `{{def9}} check` after every change to a contract, handler or the config. It compiles the app and names operations without a handler, which TypeScript alone doesn't catch.
- `{{def9}} describe` prints the app's modules and operations as JSON.
- `{{def9}} migrate new <name>` after changing a model. Review the migration it writes, and never edit one that has been applied.

Easy to get wrong:

- Handlers, services, models and jobs import from `@def9/core/server`. Contracts and a module's `index.ts` import from `@def9/core`.
- Browser code imports a module's `contract.ts`, never its `index.ts`.
- Relative imports end in `.ts`.
- In a module's `index.ts`, assign `defineModule()` to a `const` and export that. The compiled app can't find the module's files from `export default defineModule(...)`.

<!-- def9:end -->
