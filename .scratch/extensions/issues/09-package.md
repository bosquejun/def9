# What a published package must declare, and how names stay unique

Type: grilling
Status: resolved
Blocked by: 03, 04

## Question

What must a package on npm declare, so that the CLI, an app's startup checks and the directory can use it? Which of that can be read without running its code?

- **In `package.json`:** keywords, whether it's a module, an extension or both, its module ID, what it extends, and the versions of Def9 and of other modules it works with.
- **Names:** which npm names to suggest, and that `@def9` stays for official packages. A module's ID names its tables, addresses and permissions, so two modules with the same ID can't be installed together. Can an app give one another ID?
- **Checks:** what is checked before publishing, when installing and at startup.
- **Docs:** whether it must bring documentation for people and coding agents.

## Answer

Settled on 25 and 26 December 2026. A package describes itself in `package.json`, and everything there can be read without running its code.

```json
{
  "keywords": ["def9", "def9-module"],
  "peerDependencies": {
    "@def9/core": "^0.2.0",
    "@def9/organizations": "^0.2.0"
  },
  "def9": {
    "type": "module",
    "id": "plan-limits",
    "category": "payments",
    "extends": ["organizations.createInvite"],
    "needs": ["billing"]
  }
}
```

- **Keywords:** two. `def9` for every module and adapter, and one for its kind: `def9-module` for a module, extensions included, or `def9-adapter` for an adapter.
- **The `def9` block:** `type` is `module` or `adapter`. Both have an `id`. A module also has `extends` when it adds to others, with the operations by module ID as `def9 describe` prints them, and `needs` for the modules it only calls. A package is an extension when `extends` isn't empty. One that covers every module will say `"*"`, once such a place exists. An `icon` is optional.
- **Who writes it:** a Def9 command should, from the code. Until [10](10-authoring.md) decides which, authors copy it from `def9 describe`. The site's build compares ours with their code.
- **Module IDs:** the directory refuses a second package with an ID that is already listed. An app can't rename a module in the first version. Packages outside the directory can still clash, and `defineConfig()` refuses those.
- **Versions:** only in `peerDependencies`, which must have `@def9/core`. How wide a range should be is for [12](12-versions.md).
- **npm names:** `def9-audit-log` or `@acme/def9-audit-log` is suggested, never enforced. `@def9/` means official.
- **Category:** in the block. For a module: identity, payments, administration or other. A new one is added once about three packages in "other" would fit it. For an adapter: server, database or cache. When a module has none we know, the weekly job suggests one, and whoever merges corrects it in [the directory's file](13-directory.md).
- **Tags:** the other npm keywords, for search only.
- **To be listed:** CI requires both keywords, a valid block, `@def9/core` in `peerDependencies`, a README, a license and a link to the source. Docs for coding agents are optional. CI never runs the package's code, so the page says that being listed doesn't mean a package is safe.

Still open: `def9 check` compares ranges only for Def9's own packages, not between two packages from other authors.
