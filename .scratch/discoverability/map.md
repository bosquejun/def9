# Get ten developers running Def9

Label: wayfinder:map

## Destination

A decided plan that gets ten independent developers to a running Def9 app by 31 March 2027. It covers how people and AI assistants find Def9, what they read, what coding agents need to write working Def9 code, and how the launch goes.

## Notes

- Domain: documentation, search and AI-answer visibility, coding-agent support, launch.
- Audience: solo TypeScript developers who often work with a coding agent, as [PRODUCT.md](../../PRODUCT.md) says.
- Build each settled decision in its own session as soon as its ticket closes. Don't wait for the whole map.
- Use free tools and unpaid promotion only. Claude plans and drafts. The developer approves and posts everything public.
- Count the ten by hearing from them. Traffic, stars and npm downloads are early signals, not the goal.
- Claim only what [PRODUCT.md](../../PRODUCT.md) lists as evidence. Never invent users, numbers or quotes.
- Follow [AGENTS.md](../../AGENTS.md) and [DESIGN.md](../../DESIGN.md). Docs pages cover only what works today.
- Skills: grilling and domain-modeling for decisions, research for research tickets, impeccable for page design.
- This repository is public, and so are this map and its research branches.
- Starting point on 22 December 2026: each docs page has its own title, description, canonical address and structured data. The site has a sitemap, `llms.txt`, `llms-full.txt` and a Markdown copy of each page. def9.dev was registered that day, and a web search for Def9 found nothing about it.

## Decisions so far

- [How developers and AI assistants look for something like Def9](issues/01-search-demand.md): they search for boilerplates, starter kits and admin panels, not modular frameworks, and Def9 doesn't appear yet.
- [What gets docs crawled and cited in late 2026](issues/02-crawl-and-citation.md): indexing comes first and no markup raises citations by itself, so verify the site, fix the duplicate host and serve `.md` addresses.
- [How comparable frameworks equip coding agents](issues/03-agent-support.md): docs inside the npm package plus an `AGENTS.md` pointer has the best evidence, and agents rarely open `llms.txt` or skills unprompted.
- [Which launch channels fit, and their self-promotion rules](issues/04-launch-channels.md): no channel is likely to deliver ten running apps alone, and the best ones should wait until strangers can install unaided.
- [Register def9.dev with search engines](issues/05-search-registration.md): Google Search Console is set up, and Bing is skipped.
- [What Def9 should be known as](issues/06-positioning.md): a TypeScript framework for SaaS apps, with auth, teams and an admin as modules you install instead of a boilerplate you maintain.
- [Which pages to write](issues/09-pages.md): three fair comparisons and two tutorials, all in the docs, starting with Def9 or a SaaS boilerplate. No blog, and more pages only when Search Console shows what people search for.
- [Which site changes to make for search and AI answers](issues/08-site-changes.md): redirect def9.vercel.app, serve Markdown at each page's own `.md` address, and add dates where they're accurate. Speed, `Accept` headers and more structured data are left alone.
- [What coding agents get from Def9](issues/10-agent-kit.md): a short `AGENTS.md` in each app that points to docs inside `@def9/core`, tested by having an agent build a module the docs don't contain.
- [What must be true before a public launch](issues/11-launch-readiness.md): three new developers in a row install Def9 without help, Windows and macOS are tested, and questions, bugs and security reports each have a place.
- [How we measure progress](issues/07-measurement.md): count developers who tell us their app runs, aim for three, six and ten by the end of January, February and March, and write the numbers in [one file](progress.md) every two weeks.
- [Where to launch, in what order, and where developers can reach us](issues/12-launch-plan.md): direct invitations in January, one article and the newsletters in February, Show HN on 2 March if the account may post, then Reddit.

## Not yet specified

- Whether Def9's description should mention coding agents, once the agent files ship and the test passes.
- Whether a directory of community modules would bring people in, and what it needs first. [What it is and how packages get in](../extensions/issues/13-directory.md) is decided.
- How to keep momentum after launch: how often to publish, and what to do with what the first developers struggle with.

## Out of scope

- A public demo. The preview map [keeps it local](../preview/issues/03-demo.md) until ten developers have tried Def9.
- Bing Webmaster Tools and IndexNow. The developer [chose Google only](issues/05-search-registration.md).
- Paid promotion: ads, sponsorships and paid AI-visibility trackers. Ten developers is reachable without them.
- Telemetry in the CLI. It could cost trust, and conversations show where people get stuck.
- MCP tools inside Def9 apps. The [preview scope](../../docs/specs/v0.1/README.md) defers them. A docs MCP server is still open.
- Translations.
- New product features, such as PostgreSQL or email.
