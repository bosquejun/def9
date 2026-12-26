# What the directory lists, and who gets in

Type: grilling
Status: open
Blocked by: 03, 09

## Question

What does the directory page on def9.dev show, and how does a package get onto it?

- By itself from npm, after a review, or by pull request. Who spends that time, and how does a harmful or abandoned package come off?
- What each entry shows: module or extension, what it extends, which Def9 versions it works with, its last release, its source, and whether it's official.
- How it stays up to date, since the site is static.
- Whether UI blocks belong on it too.
- When to open it. On 23 December 2026 npm had no Def9 packages from other authors, and an empty directory looks abandoned. The [discoverability map](../../discoverability/map.md) still asks whether one would bring people in.

## What the code does today

Written on 25 December 2026, when the user asked to start building the directory. [Its page](../../../apps/docs/content/docs/%28modules%29/catalog.mdx) had to answer some of these questions, and all of the answers can still change.

- **When it opened:** it replaced the docs page that already listed Def9's modules, so it was never empty. It ends by asking authors for theirs.
- **Where it is:** a page of its own at `/directory`, laid out like the landing page. The address matches its name in the header, and suits an extension as well as a module. The old address, `/docs/catalog`, leads there. The landing page's header links to it as Directory. The steps for authors are in the guide, under [Share a module](../../../apps/docs/content/docs/%28guide%29/modules.mdx).
- **What's on it:** modules, extensions and adapters, in one list of cards. A badge says which of the three a card is, instead of a section for each. No UI blocks. Adapters are a type of their own, settled with the user on 25 December 2026, because one goes in its own setting in the config and never in `modules`. Only Def9's are listed. Other authors can't add one until someone asks.
- **Its order:** by category, the way [09](09-package.md) settled it. In each category Def9's own come first, then other authors' by name. Three categories cover the five packages of today, but not a module for something like file uploads. An author can suggest another one in the pull request.
- **Who gets in:** anything made with `defineModule()` that's on npm and has code people can read. Its author adds it to [a list](../../../apps/docs/content/directory.json) with a pull request. The build checks the entry, not the package. The guide says that Def9 doesn't check the code, and so does the page once it has a package by someone else. Someone still has to merge it.
- **How one comes off:** anyone can propose to delete its entry. Nothing looks for harmful or abandoned packages.
- **What an entry shows:** its name and npm name, its type, its category, one sentence and the command that installs it. An author can name a free Hugeicons icon for their piece, which the build looks up. No logos, because someone would have to review each one. What an extension adds to and needs is on its own page, and in the Markdown copy of this one. Not its last release or the Def9 versions it works with, because a static page would soon show old ones.
- **Who makes it:** every card and page says who, such as By Def9 or By Acme, and nothing else marks a package as official or as someone else's. Settled on 25 December 2026. An author writes the name in `author`. The build refuses one with Def9 in it, and whoever merges the pull request compares any other with the account that has the code. It's plain text, and the search finds it. There's no Verified mark, which would promise that someone checks every release. A page for each author, and a filter by author, can wait until there are enough packages.
- **Downloads:** a card and its page show npm's count for the last month, which the build looks up, so it's as old as the last deploy. A month changes less in between than a week. A package that npm has no count for shows none, and the site still builds when npm doesn't answer. New packages get many downloads from mirrors and scanners, so a count says little about how many people use one, and the order doesn't go by it.
- **Where a card leads:** to a page of ours at `/directory/<id>`, made from the same entry for every package. It used to lead to Def9's docs, or to an address that another author chose. Their docs and code are links on that page, so people know when they leave. Def9's own also show the "Use it" part of their README. Another author's README isn't copied, because the site can't answer for it and the copy would get old. Search engines leave these pages out, so they don't compete with the docs.
- **How it stays up to date:** Def9's own modules come from their code, their `package.json` and the front matter of their pages. Other authors write theirs by hand, until [09](09-package.md) says what a package declares.
- **What text it takes:** plain text and `https` addresses, because the page is MDX, which runs what it finds in braces and tags.
- **Installing one:** with npm, then by hand in the config, until [11](11-adding.md) says what `def9 add` does with other packages.
- **Finding one:** a search and two filters above the cards, by type and by category. They go by what a card says, and by what an extension adds to and needs, so an author does nothing for them. The page's address keeps the choice. The site's own search has every entry too.
