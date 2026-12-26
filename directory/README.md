# Packages in the directory

Each package by another author that's listed at [def9.dev/directory](https://def9.dev/directory) has one file here. Its path is the package's name on npm, such as `@acme/audit-log.json`.

You don't add a file yourself. [Describe your package](https://def9.dev/docs/modules#share-a-module) in its `package.json` and publish it on npm. A weekly job finds it and proposes its file.

- **To correct the words, the category or the icon**, edit the file in a pull request. The job keeps what's here.
- **To take a package off**, add `"hidden"` to its file, with `"harmful"`, `"spam"`, `"impersonation"` or `"request"`. Don't delete the file, or the job proposes it again. Packages that build on a hidden one leave with it.

Def9's own packages aren't here. The site reads them from this repository. The version, the release date and the Def9 versions a package works with come from npm each time the site is built.
