# How other ecosystems publish, check and list packages

Read on 23 December 2026. **Inference** marks my own conclusions. In the answer, the words in bold are mine too. I counted entries, downloads and pull requests that day from each project's public data. I found pull requests by their titles, so those counts are approximate.

## Answer

Packages describe themselves in much the same way everywhere: an npm keyword, a short manifest and the host versions they accept. What differs is how a directory gets its entries, and that decides most of its cost (**Inference**).

- **Searching npm costs least.** One person put the Vite registry online in a day, and a daily job adds packages by itself. Astro merges one automatic pull request a week.
- **A pull request per package works while someone merges quickly.** React Native's one maintainer usually does it the same day. Nuxt has 121 open.
- **Reviewing by hand breaks first.** Obsidian switched to automated checks in May 2026, after 2,300 submissions had queued.
- **Small ecosystems started with one data file or a table in their docs,** as Better Auth did.
- **Lists go stale.** About half of Directus's and Vite's entries haven't changed in a year.

I found no directory that tests packages against host versions. Authors declare a range, and some hosts enforce it.

npm now scans every new version before anyone can install it. A small directory needn't hunt for malware itself, but it needs a quick way to take an entry off (**Inference**).

## Comparison

Each fact is linked in its section below. "Nothing found" means I looked and found no rule or check.

| Ecosystem | Entries | How a package gets in | Who keeps it up | Host version | Same name or ID twice | Old or harmful entries |
| --- | --- | --- | --- | --- | --- | --- |
| Astro | 2,405 | npm keyword, weekly pull request | One person merges it | Not shown | Nothing found | Short blocklist |
| Vite | 6,893 | npm keyword, daily, no human step | About 36 commits by hand in a year | Read from the peer range | Nothing found | A file of exceptions |
| Svelte CLI | 64 | npm keyword, searched live | Nobody, apart from a blocklist | Peer range, warns | Nothing found | Blocklist read at run time |
| Directus | 800 | npm keyword, copied by its own service | Company staff | Author's range, warns | Install refuses | Staff can block |
| Medusa | About 216 | npm keywords | Company staff | Peer range | Last one wins | Nothing found |
| Nuxt | 446 | Pull request, one file per module | Two people merge | Checked by the CLI and at startup | One file per name, advice on the rest | Weekly check finds archived ones |
| Backstage | 331 | Pull request, one file per plugin | Four people merge, one audits | Same release, by policy | Stops at startup | Hidden after a year or more |
| shadcn | 673 | Pull request to one file | One person, with automation | None found | Directory refuses | Health score sets the order |
| React Native | 2,924 | Pull request to one file | One person | Architecture flag, no version | Nothing found | Unmaintained flag and a score |
| AdonisJS | 165 | Pull request, one file per package | One person and a weekly bot | Major versions, set by the author | File name must be unique | Status, from a bot and a person |
| Better Auth | 62 | Pull request to a table in the docs | Several people | Not shown | Logs an error at startup | Nothing found |
| Strapi | 404 | Form and staff review | Company staff | Peer range | Last one wins | Nothing found |
| Convex | 218 | Form and AI-assisted review | Company staff | Peer range | The app picks the name | Nothing found |
| Obsidian | 12,058 | Form and automated review | Small team | Minimum version | Directory refuses | Failing versions leave search |

## npm itself

- **Scanning.** Since 28 July 2026 npm scans each new version before it can be installed, usually in about five minutes. It then publishes the version, holds it for a person or blocks it, and the author can appeal ([changelog](https://github.blog/changelog/2026-07-28-npm-publish-time-malware-scanning-and-dual-use-metadata/)). npm's team calls this one layer of defense, not a guarantee ([discussion](https://github.com/orgs/community/discussions/208130), September 2026).
- **Safer installs.** npm 12 (July 2026) runs no install scripts from dependencies and fetches no Git or remote-URL dependencies, unless they are allowed ([changelog](https://github.blog/changelog/2026-07-08-npm-install-time-security-and-gat-bypass2fa-deprecation/)). By default a blocked script only causes a warning ([config](https://docs.npmjs.com/cli/v12/using-npm/config)).
- **Waiting period.** npm has one, but it is off by default ([config](https://docs.npmjs.com/cli/v12/using-npm/config)). Yarn 4 refuses versions less than a day old ([settings](https://yarnpkg.com/configuration/yarnrc)). pnpm prefers versions at least a day old, and takes a newer one when nothing else matches ([settings](https://pnpm.io/settings/dependency-resolution#minimumreleaseage)).
- **Publishing.** Trusted publishing lets GitHub Actions, GitLab or CircleCI publish without a stored token ([docs](https://docs.npmjs.com/trusted-publishers)). It now makes up over half of all publishes ([discussion](https://github.com/orgs/community/discussions/215216), 10 December 2026). With staged publishing, CI uploads a version and a person approves it with two-factor authentication ([changelog](https://github.blog/changelog/2026-05-22-staged-publishing-and-new-install-time-controls-for-npm/), May 2026). It has also covered brand-new packages since [2 October 2026](https://github.blog/changelog/2026-10-02-npm-staged-publishing-now-supports-creating-new-packages/).
- **Deadline.** On 28 February 2027 npm plans to stop direct publishing with tokens that skip two-factor authentication ([changelog](https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/)).
- **Provenance** shows where a package was built. It doesn't show that the package is safe ([docs](https://docs.npmjs.com/generating-provenance-statements)).
- **Names.** The first person to publish a name keeps it. npm only steps in for trademark disputes ([policy](https://docs.npmjs.com/policies/disputes)).
- **Removal.** An author can unpublish within 72 hours if nothing depends on the package. After that it also needs fewer than 300 downloads in the past week and a single owner. Deprecating a whole package drops it from npm's search ([policy](https://docs.npmjs.com/policies/unpublish)), so a directory built on that search drops it too (**Inference**). When npm confirms malware, it removes the package and publishes an advisory ([docs](https://docs.npmjs.com/reporting-malware-in-an-npm-package)).
- **Search.** The public API returns up to 250 packages a page ([API](https://github.com/npm/registry/blob/master/docs/REGISTRY-API.md)). A keyword search can miss some ([Vite registry issue](https://github.com/vitejs/vite-plugin-registry/issues/9)).

## Found by searching npm

### Astro

- **Naming.** Authors add the keyword `astro-integration`, `astro-component` or `withastro` ([guide](https://docs.astro.build/en/guides/integrations/#publishing-your-integration-to-npm)).
- **Before installing.** The [directory](https://astro.build/integrations/) shows the description, downloads, category, and Official or New badges. It doesn't show which Astro versions a package supports.
- **CLI.** `astro add` says when an unscoped name isn't an official package, and asks before going on. It refuses a package without the integration or adapter keyword. It doesn't check the Astro version ([source](https://github.com/withastro/astro/blob/main/packages/astro/src/cli/add/index.ts)).
- **Directory.** A [weekly job](https://github.com/withastro/astro.build/blob/main/.github/workflows/weekly.yaml) searches npm and opens one pull request with new and vanished packages. There are 2,405 entries, 27 of them official, and 1,342 were first published in 2026.
- **Cost.** One maintainer merges it, mostly within hours. A typical week adds 50 to 70 packages ([example](https://github.com/withastro/astro.build/pull/2878)).
- **Removal.** A [hand-kept file](https://github.com/withastro/astro.build/blob/main/scripts/integrations.json) blocks about 58 names, mostly tests, and corrects single entries.
- **Author tools.** A component template. The guide names no test tool.
- **Changed later.** The hand-picked featured list went in July 2024 because nobody kept it current ([#1185](https://github.com/withastro/astro.build/pull/1185)). In March 2026 over 1,000 Markdown files became one JSON file ([#2266](https://github.com/withastro/astro.build/pull/2266)), and the update fell from about 24 minutes to 2 ([#2271](https://github.com/withastro/astro.build/pull/2271)).

### Directus Marketplace

- **Naming.** The keyword `directus-extension`, plus a `directus:extension` field with the type and the host range. The scaffolder fills them in ([docs](https://directus.com/docs/guides/extensions/marketplace/publishing)).
- **Host versions.** The page shows the author's range and a warning when it doesn't match. Directus chose this because it can't test every version ([post](https://directus.com/resources/building-a-marketplace), March 2024).
- **Before installing.** People see downloads, version, date, license, size, publisher and README. Installing refuses a second extension with the same name, but not a version mismatch ([source](https://github.com/directus/directus/blob/main/api/src/services/extensions.ts)).
- **Trust.** By default only app extensions and sandboxed server extensions can be installed from the Marketplace. A setting opens the rest ([config](https://directus.com/docs/configuration/extensions)).
- **Directory.** Directus runs its own service that copies matching packages from npm every few hours. It lists 800 extensions, and 452 haven't changed in a year ([registry](https://registry.directus.io/extensions)).
- **Removal.** Staff can block an extension. Authors ask by email ([docs](https://directus.com/docs/guides/extensions/marketplace/publishing)).
- **Author tools.** One command scaffolds, builds and links an extension. It also checks that the build, manifest, license and README exist ([docs](https://directus.com/docs/guides/extensions/cli)).
- **Changed later.** Three months after launch, Directus wrote that automatic listing had let unfinished extensions in, and that it wanted quality checks ([post](https://directus.com/resources/feedback-powers-extensions-directus-marketplace)).

### Vite Plugin Registry

- **Start.** One person built it and put it online on 4 January 2026. It is a static site, and a [daily job](https://github.com/vitejs/vite-plugin-registry/blob/main/.github/workflows/collect-plugins.yml) searches npm and commits one JSON file. It opened with 3,727 packages and now has [6,893](https://registry.vite.dev).
- **Cost.** Only about 36 of its [473 commits](https://github.com/vitejs/vite-plugin-registry/commits/main/) were made by hand.
- **Host versions.** It reads the peer range, or an optional field in `package.json`. Without either, the page says unknown ([guide](https://registry.vite.dev/guide/compatibility)). Of the packages with the `vite-plugin` keyword, 70% declare a Vite range.
- **Corrections.** 48 [patches](https://github.com/vitejs/vite-plugin-registry/blob/main/docs/guide/patches.md) fix an entry or leave one out.
- **Weak spot.** Half of the entries haven't changed in a year.

### Svelte's `sv add`

- **Start.** Community add-ons arrived in March 2026 ([#997](https://github.com/sveltejs/cli/pull/997)). There is no directory page. Since November 2026 the CLI lists npm packages with the keyword `sv-add`, sorted by downloads ([#1503](https://github.com/sveltejs/cli/pull/1503)). There are [64](https://registry.npmjs.org/-/v1/search?text=keywords:sv-add&size=1).
- **Before installing.** The CLI shows the name, version and repository, says nobody has reviewed the code, and asks ([docs](https://svelte.dev/docs/cli/sv-add)).
- **Removal.** The CLI reads a [blocklist](https://github.com/sveltejs/cli/blob/main/packages/sv/blocklist.json) from GitHub each time, so blocking a package needs no release ([source](https://github.com/sveltejs/cli/blob/main/packages/sv/src/core/npm-registry.ts)). It is empty so far.
- **Author tools.** A template and test helpers. An add-on built for another major version of `sv` gets a warning and isn't listed ([guide](https://github.com/sveltejs/cli/blob/main/documentation/docs/30-add-ons/99-community.md)).
- **Changed later.** Names had to be scoped at first. That rule went in August 2026 ([#1216](https://github.com/sveltejs/cli/pull/1216)).

### Medusa

- **Directory.** Medusa searches npm for the keywords `medusa-v2` and `medusa-plugin-integration`. It lists only plugins that connect an outside service ([docs](https://docs.medusajs.com/learn/fundamentals/plugins/create)). npm returns 347 and the [page](https://medusajs.com/integrations) has about 216, so something filters them (**Inference**).
- **Host versions.** Plugins list Medusa's packages as peer dependencies ([docs](https://docs.medusajs.com/learn/fundamentals/plugins/create)).
- **Clashes.** When two modules share a name, the last one wins without a warning ([source](https://github.com/medusajs/medusa/blob/develop/packages/core/utils/src/common/define-config.ts)).

## Listed by pull request

### Nuxt

- **Naming.** `@nuxt/` is official, `@nuxtjs/` is for proven community modules, and others often start with `nuxt-` ([docs](https://nuxt.com/docs/4.x/guide/modules/ecosystem)). Authors are advised to prefix what they add, such as components and routes ([docs](https://nuxt.com/docs/4.x/guide/modules/best-practices)).
- **Host versions.** A module declares its range in code. It can also name other modules it needs, with their ranges ([docs](https://nuxt.com/docs/4.x/api/kit/modules)). If the range doesn't match, Nuxt warns and leaves the module out, or stops if the app asks for that ([source](https://github.com/nuxt/nuxt/blob/main/packages/kit/src/module/define.ts)).
- **CLI.** `nuxt module add` accepts any npm package. It asks, with No as the default, when the range doesn't match or the package doesn't look like a module. It can pick an older version that fits ([source](https://github.com/nuxt/cli/blob/main/packages/nuxt-cli/src/commands/module/add.ts)).
- **Directory.** One YAML file per module, 446 now. A script fills in most fields from the module's repository ([README](https://github.com/nuxt/modules#readme)). [Checks](https://github.com/nuxt/modules/blob/main/lib/modules.ts) cover the name, category, links, npm package and archived repositories. They run again every [Monday](https://github.com/nuxt/modules/blob/main/.github/workflows/sync.yml).
- **Cost.** Since July 2026: 216 pull requests, 109 merged, half of those within a day, and 74 still open. In all, 121 are open and the oldest is almost four years old ([list](https://github.com/nuxt/modules/pulls)). Two people merge nearly all of them.
- **Removal.** By hand, such as one archived module in December 2026 ([#1786](https://github.com/nuxt/modules/pull/1786)).
- **Author tools.** A starter with a playground, linting, tests and a release script ([docs](https://nuxt.com/docs/4.x/guide/modules/getting-started)). A test library runs the module inside a small app ([docs](https://nuxt.com/docs/4.x/guide/modules/testing)).
- **Changed later.** Authors now open a pull request directly, without an issue first. A [bot](https://github.com/nuxt/modules/blob/main/.github/agentscan.yml) closes those from automated accounts.

### Backstage

Backstage has the closest match to Def9's modules and extensions. A plugin is a feature, and a module adds to someone else's plugin.

- **Naming.** Authors use their own prefix, then the plugin's ID ([docs](https://github.com/backstage/backstage/blob/master/docs/tooling/package-metadata.md)). The `backstage` field says what the package adds to, and the packing command checks it. A minimal version of that shape:

```json
{
  "name": "@acme/backstage-plugin-catalog-backend-module-staff",
  "backstage": {
    "role": "backend-plugin-module",
    "pluginId": "catalog",
    "pluginPackage": "@backstage/plugin-catalog-backend"
  }
}
```

- **Clashes.** The backend stops at startup when a plugin ID is registered twice, or a module ID twice for one plugin ([source](https://github.com/backstage/backstage/blob/master/packages/backend-app-api/src/wiring/BackendInitializer.ts)).
- **Host versions.** Releases are monthly. By policy, the app's core packages come from the same release as its plugins, or a newer one ([policy](https://github.com/backstage/backstage/blob/master/docs/overview/versioning-policy.md)).
- **Before installing.** The [page](https://backstage.io/plugins) shows the entry's description and a docs link, and nothing about versions. Detail pages have been proposed since November 2026 ([#37056](https://github.com/backstage/backstage/pull/37056)).
- **Directory.** One YAML file per plugin, with a title, author, category, short description, docs link and npm name ([docs](https://github.com/backstage/backstage/blob/master/docs/plugins/add-to-directory.md)). A [script](https://github.com/backstage/backstage/blob/master/scripts/verify-plugin-directory.js) checks it in CI. It began in September 2020 with about ten entries, on a page a community member built ([post](https://github.com/backstage/backstage/blob/master/microsite/blog/2020-09-30-plugin-marketplace.mdx)).
- **Cost.** 39 pull requests in 2026, 25 merged, with a median wait of six days. Four people merged them, and one person runs the audit.
- **Removal.** Every three months a script marks plugins with no npm release for a year as inactive. Those still quiet at the next audit are hidden, and an update brings them back ([docs](https://github.com/backstage/backstage/blob/master/docs/plugins/plugin-directory-audit.md)). The last audit hid 48 ([#36602](https://github.com/backstage/backstage/pull/36602)).
- **Author tools.** A command that scaffolds a plugin or a module ([docs](https://github.com/backstage/backstage/blob/master/docs/backend-system/building-plugins-and-modules/01-index.md)), and a helper that starts a test backend with mock services ([docs](https://github.com/backstage/backstage/blob/master/docs/backend-system/building-plugins-and-modules/02-testing.md)).
- **Changed later.** The audit only came five years in ([#32871](https://github.com/backstage/backstage/pull/32871), February 2026).

### shadcn

- **What it lists.** Registries whose code is copied into an app, not npm packages. An entry has a namespace, homepage, URL, description and logo ([docs](https://ui.shadcn.com/docs/registry/registry-index)). I found no field for host versions.
- **Clashes.** The directory refuses a name it already has ([source](https://github.com/shadcn-ui/ui/blob/main/apps/v4/lib/registry-directory.ts)) and names it reserves ([workflow](https://github.com/shadcn-ui/ui/blob/main/.github/workflows/validate-registries.yml)).
- **Before installing.** People can print an item, or see what `add` would change, before anything is written ([docs](https://ui.shadcn.com/docs/registry/namespace)). The [directory](https://ui.shadcn.com/docs/directory) tells them to review the code.
- **Cost.** The list grew from 33 entries in October 2025 to [673](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/directory.json). One person merged all of them. Since July 2026 there have been 837 pull requests about registries, about three quarters of them for the directory. 207 are still open. Since September the maintainer moves single requests into batches, now with an agent's help ([example](https://github.com/shadcn-ui/ui/pull/13181)).
- **Health checks.** Since August 2026 a job tests every registry, and the result sets the order of the list. Failing doesn't remove an entry, and the docs say it is no security review ([docs](https://ui.shadcn.com/docs/registry/health)). I found one entry removed, for a registry that was closing ([#12708](https://github.com/shadcn-ui/ui/pull/12708)).
- **Author tools.** A template registry and a build command ([docs](https://ui.shadcn.com/docs/registry/getting-started)).

### AdonisJS

- **First try.** A [server app](https://github.com/adonisjs-community/adonis-packages) with a database cache, from December 2021. Its last merge was in January 2026, and 16 pull requests were left open.
- **Second try.** In June 2026 one person replaced it with [YAML files](https://github.com/adonisjs-community/packages#readme) and a script much like Nuxt's. The file name is the package's name, and the author lists the AdonisJS major versions it supports. A weekly bot records release dates and archived repositories. A person ticks a box to mark a package stale.
- **Result.** 145 packages moved over, and 63 of them were marked stale. The [page](https://adonisjs.com/packages) now has 165.

### React Native, Better Auth, Starlight and Payload

- **React Native Directory** has run on [one JSON file](https://github.com/react-native-community/directory) since 2017. [CI](https://github.com/react-native-community/directory/blob/main/scripts/validate-new-entries.ts) checks that the package and repository exist and match. One person merged 485 pull requests in the second half of 2026. An entry can flag support for the New Architecture, but not for versions. Fixed rules, such as time since the last update, give it a [score](https://github.com/react-native-community/directory/blob/main/util/scoring.ts). 206 entries are flagged unmaintained, and Expo's project checker reads the list ([docs](https://docs.expo.dev/develop/tools/)).
- **Better Auth** has a [table in its docs](https://better-auth.com/docs/plugins/community-plugins), fed by [one file](https://github.com/better-auth/better-auth/blob/main/docs/lib/community-plugins-data.ts) with a name, link, description and author. It says the 62 plugins aren't verified. Half of its merged pull requests waited under a day. When two plugins claim one URL, the app logs an error and starts anyway ([source](https://github.com/better-auth/better-auth/blob/main/packages/better-auth/src/api/index.ts)).
- **Starlight** has about 50 plain links on a [docs page](https://starlight.astro.build/resources/plugins/).
- **Payload** has no directory. Its docs point to a GitHub topic ([docs](https://payloadcms.com/docs/plugins/overview)).

## Reviewed by staff

### Strapi Market

- **Naming.** The `strapi` field gives the plugin's name. A second plugin with the same name replaces the first without a warning (**Inference** from the [source](https://github.com/strapi/strapi/blob/develop/packages/core/core/src/loaders/plugins/get-enabled-plugins.ts)).
- **Rules.** A form, then a first review within seven business days. Plugins must be free, MIT-licensed and documented in English, list Strapi as a peer dependency, and have no known vulnerabilities. Names can't suggest that Strapi endorses them ([guidelines](https://community.strapi.io/help/market-guidelines)).
- **Before installing.** A listing shows the author, latest version, release date, install command and README ([example](https://community.strapi.io/marketplace/strapi-plugin-meilisearch)). Strapi's CLI has no command to install a plugin, so nothing can refuse one ([source](https://github.com/strapi/strapi/blob/develop/packages/core/strapi/src/cli/commands/index.ts)).
- **After approval.** New versions appear by themselves ([guide](https://strapi.io/blog/how-to-publish-a-strapi-5-plugin-to-npm-and-the-strapi-market)), so nobody reviews them again (**Inference**). The [Market](https://community.strapi.io/marketplace) has 404 listings.
- **Removal.** The guidelines have no rule for it. A recommended plugin was still listed after its repository was archived ([#26463](https://github.com/strapi/strapi/issues/26463)).
- **Author tools.** One package that scaffolds, builds, watches and verifies ([repository](https://github.com/strapi/sdk-plugin)).
- **Changed later.** Strapi took the marketplace out of its admin panel in January 2026 because it added too little ([#24958](https://github.com/strapi/strapi/pull/24958)).

### Convex, Vendure and n8n

- **Convex** components own their tables, as Def9 modules do. The app can install one under another name, and each copy gets its own tables ([docs](https://docs.convex.dev/components/using)). The [directory](https://www.convex.dev/components) lists 218, sent in by form and reviewed with AI help ([app](https://github.com/convex/components-submissions-directory)). The author template lists Convex as a [peer dependency](https://github.com/convex/templates/blob/main/template-component/package.json), and has a release workflow with trusted and staged publishing ([guide](https://github.com/convex/templates/blob/main/template-component/PUBLISHING.md)).
- **Vendure** stops the server at startup when a plugin's range doesn't match ([source](https://github.com/vendurehq/vendure/blob/master/packages/core/src/bootstrap.ts)). In December 2024 it added a setting to skip that for chosen plugins ([#2958](https://github.com/vendurehq/vendure/issues/2958)). In November 2026 it loosened the check, which had blocked its own test releases ([#6009](https://github.com/vendurehq/vendure/pull/6009)).
- **n8n** lets anyone publish under a name rule and a keyword. A second, verified group is reviewed, which can take four weeks, and must be published from GitHub Actions with provenance ([docs](https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes)). A blocklist stops known bad packages from being installed ([docs](https://docs.n8n.io/integrations/community-nodes/blocklist)).

### Obsidian and WordPress

Neither uses npm, but both show how review scales.

- **Obsidian.** A small team reviewed first submissions by hand, and never reviewed updates. The queue grew faster once coding agents wrote plugins. In May 2026 it moved to automated checks of every version. A version that fails drops out of search within a day, and people now look at popular or reported plugins ([post](https://obsidian.md/blog/future-of-plugins/)). Each plugin declares the oldest app version it supports, and an ID ([docs](https://github.com/obsidianmd/obsidian-developer-docs/blob/main/en/Reference/Manifest.md)) that no other listed plugin has ([docs](https://github.com/obsidianmd/obsidian-developer-docs/blob/main/en/Plugins/Releasing/Submit%20your%20plugin.md)). Its [list](https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json) went from 2,750 plugins on 1 May to 12,058 today.
- **WordPress.** The review queue reached about 1,050 plugins in April 2026. It cleared after three new volunteers joined ([post](https://make.wordpress.org/plugins/2026/06/13/update-on-the-status-of-the-team-june-2026/)). Every release is now also scanned during a six-hour wait ([post](https://make.wordpress.org/plugins/2026/09/09/automated-security-review-for-plugin-releases/)). A plugin can name the plugins it needs, and can't be turned on without them ([post](https://make.wordpress.org/core/2024/03/05/introducing-plugin-dependencies-in-wordpress-6-5/)).

## What it means for Def9

These are options with their evidence, not decisions.

### Where Def9 stands

- `defineConfig()` already refuses two modules with one ID ([config.ts](../../../packages/def9/src/app/config.ts)). The clash is caught early, but the app can't use both.
- `def9 add` accepts four names, and always installs the CLI's own version ([add.ts](../../../apps/cli/src/commands/add.ts)).
- `def9 check`, `build` and `develop` stop when any installed module needs another version of a `@def9/*` package, whoever wrote it ([versions.ts](../../../apps/cli/src/versions.ts)). Vendure and Fastify check ranges when the app starts too ([docs](https://github.com/fastify/fastify-plugin#readme)).
- **Inference:** a community module can hold an app back at every minor release. Before 1.0 a minor release may need changes in an app ([distribution.md](../../../docs/def9/distribution.md)). A range such as `^0.1.6` accepts only 0.1 releases ([semver](https://github.com/npm/node-semver#caret-ranges-123-025-004)), so the author has to publish again before the app can move. `def9 upgrade` moves only official packages ([upgrade.ts](../../../apps/cli/src/commands/upgrade.ts)).
- No Def9 package has a Def9 keyword yet, so there is nothing to search npm for ([package.json](../../../packages/def9/package.json)).
- Def9's own test helpers aren't published, so other authors can't use them ([package.json](../../../tests/support/package.json)).

### How the directory gets its entries

| Option | Work for one person | Evidence | Weak spot |
| --- | --- | --- | --- |
| No page yet, only a keyword and a link to npm's search | None | Payload, early Svelte | npm shows no module ID or Def9 version |
| One data file behind a docs page, by pull request | A check and a merge per package, whenever one comes in | Better Auth, Backstage, AdonisJS | Requests wait, entries go stale |
| Weekly npm search that opens one pull request | One review a week | Astro | Authors must set the keyword |
| Daily npm search that commits by itself, plus a short file of blocks and corrections | Close to none | Vite | def9.dev names packages nobody has looked at |

**Inference:** the work is my estimate. All of these fit a static site, and the last three can share one file format. Starting with the data file doesn't rule out a search later. None of them needs a server, and AdonisJS replaced its own with files.

### What an entry says

- **Read from npm:** version, release date, downloads, license, repository and the `@def9/core` range. Vite shows that most authors do declare a range.
- **Ask the author:** the module ID, whether it is a module or an extension, and which module an extension adds to. Backstage puts the last two in `package.json`, where a CLI can read them too.
- **Say plainly** that nobody reviewed the code, as Better Auth and Svelte do.

### Clashing IDs

- **Refuse at startup,** as now and as Backstage does. It is simple, but one of the two modules has to go.
- **Refuse in the directory too,** as shadcn and Obsidian do. It only covers listed packages. Official IDs can be reserved the same way.
- **Ask for a prefix,** as Nuxt advises. Nothing enforces it.
- **Let the app rename a module,** as Convex does. It is the only full fix here, and the most work, because an ID also names tables, URLs and permissions in Def9 (**Inference**).
- Avoid letting the last one win, as in Medusa and Strapi. Both modules would claim the same tables (**Inference**).

### Def9 versions

- **Keep strict ranges.** Honest, but one slow author can hold an app back.
- **Let authors declare wide ranges,** such as `>=0.1 <1`. Nothing blocks an upgrade, but a break shows up while the app runs.
- **Add a way to skip the check for one module.** Vendure's maintainer added this because a plugin's author may be slow to widen a range that would still work ([#2958](https://github.com/vendurehq/vendure/issues/2958)).
- **Choose a module version that fits,** as Nuxt's CLI does, and have `def9 upgrade` list modules with no fitting version before it changes anything.

### What `def9 add` shows and refuses

- **Refuse** a package without the Def9 keyword or manifest, as Astro does, and one on a blocklist read at run time, as Svelte does.
- **Show** the version, repository, last release and range. Then ask, with No as the default when the range doesn't match, as Nuxt does.
- **Check the name's format** before passing it to a package manager. Svelte does, because a name can look like a command flag.
- **Expect a wait with Yarn 4.** It refuses versions less than a day old, so `def9 add` probably fails for a day after each Def9 release too (**Inference**, not tested).

### Old and harmful packages

- Report malware to npm first, because npm can remove it for everyone. Your own blocklist covers the time until then.
- Hide or label by a rule, not by judgment. Backstage's one-year rule is the simplest. React Native gets complaints about wrong labels ([example](https://github.com/react-native-community/directory/issues/2395)).

### What authors get

- A template, and a test helper that runs the module in a small app. Nuxt, Svelte and Backstage have both.
- A release workflow with trusted publishing, and staged publishing for a final approval, as Convex ships.
- Def9's own [release job](../../../.github/workflows/release.yml) publishes with a stored token. If that token skips two-factor authentication, npm's 28 February 2027 deadline applies to it. A template shouldn't copy it.

### What to avoid

- A hand-picked featured list, which Astro dropped.
- A marketplace inside the admin, which Strapi removed.
- Manual review of every submission, which Obsidian couldn't keep up with.

## Not found

- How many hours any maintainer spends. Pull request counts and waiting times are the closest measure.
- How often npm, Directus or Strapi has taken a package off.
- Whether a person at Medusa picks its listed plugins.
- Real review times at Strapi, n8n and Convex. I only have what they promise.
- How shadcn's agent decides, and whether it refuses anything.
- Whether Obsidian's list got better or worse as it grew.
- What kind of token Def9 uses to publish.
