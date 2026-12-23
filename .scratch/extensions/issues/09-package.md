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
