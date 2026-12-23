# How other ecosystems publish, check and list packages

Type: research
Status: resolved

## Question

How do ecosystems built on npm publish, check and list packages from other developers? Cover Astro integrations, Nuxt modules, the Directus Marketplace, the Strapi Market, Backstage's plugin directory and shadcn's registry directory, and others that teach something. Include what npm itself offers against harmful packages in late 2026.

For each, record:

- how packages are named and tagged, what they declare about themselves, and how clashing names or IDs are avoided
- how a package says which versions of the host it works with, and who checks that and when
- what a person sees before installing, and what a CLI refuses
- how a directory finds packages (by itself, by review or by pull request), what it shows, and who keeps it up
- how harmful or abandoned packages are taken off
- which templates and test tools authors get
- what the maintainers later changed or regretted

## Answer

Packages describe themselves in much the same way everywhere: an npm keyword, a short manifest in `package.json` and the host versions they accept. How a directory gets its entries decides most of the work of keeping it up.

- **Searching npm by keyword costs least.** A daily job adds packages to Vite's registry with nobody involved. Astro's job opens one pull request a week, and one person merges it.
- **A pull request per package works only while someone merges quickly.** Nuxt has 121 open.
- **Reviewing every submission by hand breaks first.** Obsidian switched to automated checks in May 2026, with more than 2,300 submissions waiting.
- **Lists go stale.** About half the entries in the Directus and Vite lists haven't changed in a year. Backstage marks a plugin inactive after a year without a release, and hides it at the next audit.
- **Nobody tests packages against host versions.** Authors declare a range, and some hosts check it.
- **npm scans each new version for malware** before anyone can install it, since July 2026. It can miss some, so a directory still needs a quick way to take an entry off.

What this means for Def9, still to be decided:

- An app can't use two modules with the same ID, because the config refuses them. Convex avoids this by letting the app rename one.
- `def9 check`, `build` and `develop` stop when a module needs another version of a Def9 package than the one installed, whoever wrote the module. One author who is slow to publish could keep an app from moving to a new minor version.
- None of our own packages has a Def9 keyword yet, so there is nothing to search npm for.

Pull request counts are approximate, and no project says how many hours its directory takes. The points about Def9 come from reading the code. Nothing was installed or run.

Full findings and sources: [How other ecosystems publish, check and list packages](https://github.com/bosquejun/def9/blob/research/extensions-publishing-patterns/.scratch/extensions/research/03-publishing-patterns.md).
