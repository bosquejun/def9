# What a published package must declare, and how names stay unique

Type: grilling
Status: open
Blocked by: 03, 04

## Question

What must a package on npm declare, so that the CLI, an app's startup checks and the directory can use it? Which of that can be read without running its code?

- **In `package.json`:** keywords, whether it's a module, an extension or both, its module ID, what it extends, and the versions of Def9 and of other modules it works with.
- **Names:** which npm names to suggest, and that `@def9` stays for official packages. A module's ID names its tables, addresses and permissions, so two modules with the same ID can't be installed together. Can an app give one another ID?
- **Checks:** what is checked before publishing, when installing and at startup.
- **Docs:** whether it must bring documentation for people and coding agents.

## Notes

Settled on 25 December 2026. Our five have the keyword and the category from the next release:

- **Keyword:** every published module has the npm keyword `def9-module`, extensions included.
- **Category:** one per package, from a short list that Def9 keeps, in `package.json` as `"def9": { "category": "payments" }`. The list starts with the groups in the docs: identity, payments and administration. It doesn't belong in `defineModule()`, because it changes nothing at runtime and the directory must read it without running code. For now the directory reads only ours there, and other authors write theirs in [its list](../../../apps/docs/content/directory.json).
- **Adapters:** each has the keyword `def9-adapter` and a category of its own kind: server, database or cache.
- **Official:** a package under the `@def9` scope on npm, and no other. Nobody else can publish there, so no package has to declare it.

Proposed, still to be decided here:

- **Tags:** the npm keywords authors already write, for search only.
- **What it extends:** taken from `adds` when publishing, never written by hand.
