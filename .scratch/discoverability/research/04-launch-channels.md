# Launch channels and their rules

Label: wayfinder:research

Read on 22 December 2026. The goal is ten independent developers with a running Def9 app by 31 March 2027. Lines marked _inference_ are my judgment, not a source's.

## Answer

No free channel here is likely to deliver ten running apps by itself. Use launches to find people willing to try Def9, then help each one through the install (_inference_).

1. **Show HN fits best, but may be closed to a new account.** Since March 2026 it is restricted for accounts without much HN history. No threshold is published, so start taking part now.
2. **A typical framework launch there gets almost nothing.** I found 13 comparable Show HN posts since January 2025. The median was 2 points and 0 comments.
3. **Console.dev's beta section is the best-matched newsletter.** It only takes pre-release developer tools, so Def9 stops qualifying once it is stable.
4. **Zod's ecosystem page is the best directory.** It asks for Zod 4 projects and merged new ones as recently as November. The big "awesome" lists are paused, stalled, age-gated or exclude frameworks.
5. **Reddit's rules couldn't be verified.** Reddit refuses automated reading. Someone must read each sidebar before posting.

Hold back Show HN, Console.dev, the Cooperpress newsletters, the main subreddits and Product Hunt until strangers have finished the install without help.

## Evidence by channel

### Hacker News

**What it allows**

- A Show HN must be something people can run. It should be non-trivial, usable now, and easy to try without a signup. Landing pages, reading material and minor version updates don't count, but a major overhaul probably does ([Show HN rules](https://news.ycombinator.com/showhn.html)).
- Posting your own work sometimes is fine if you don't use HN mainly for promotion ([guidelines](https://news.ycombinator.com/newsguidelines.html)).

**The current restriction**

- HN is "temporarily restricting Show HNs" and tells newcomers to become good contributors first ([notice](https://news.ycombinator.com/showlim)).
- The moderator says accounts without much HN history see that notice ([April 2026](https://news.ycombinator.com/item?id=47866332)). He says it is vague on purpose, because membership "is not a checklist process" ([March 2026](https://news.ycombinator.com/item?id=47389960)).
- It was still in force on 2 October 2026. In that case he spotted a blocked project posted outside Show HN and converted it himself ([comment](https://news.ycombinator.com/item?id=49938039)). That was luck, not a route to plan on.

**What it punishes**

- Asking for upvotes or comments. Submissions, accounts and sites can be penalized or banned ([FAQ](https://news.ycombinator.com/newsfaq.html)).
- Generated or AI-edited text in posts and comments ([guidelines](https://news.ycombinator.com/newsguidelines.html)), and "quickly-generated one-offs" as projects ([Show HN rules](https://news.ycombinator.com/showhn.html)). The maintainer must write the post and every reply by hand. Def9's repository openly contains agent instructions, so expect questions about how it was built (_inference_).
- Deleting a post and submitting it again ([guidelines](https://news.ycombinator.com/newsguidelines.html)).

**Repeats and the second-chance pool**

- A small number of reposts is fine if the story has had no significant attention in about a year. Otherwise a repost is buried as a duplicate ([FAQ](https://news.ycombinator.com/newsfaq.html)).
- So a post nobody noticed can be tried again. A post that did well while the install was broken uses up about a year (_inference_).
- Moderators and a few reviewers pick overlooked posts for the pool. Software then gives each a random place low on the front page. You can nominate a post by emailing hn@ycombinator.com. Your own is allowed, though they prefer others' ([explanation](https://news.ycombinator.com/item?id=26998308)). Show HN posts do get added ([example](https://news.ycombinator.com/item?id=45294776)).

### Reddit

Reddit and its help site both refused automated reading, so **no rule below is verified**. These are second-hand reports from third-party sites, at least one of which sells Reddit tools. They sometimes disagree. I found no reported account age or karma minimum for any of these subreddits. One source warns that unpublished filters are common ([Will It Stay](https://willitstay.com/r/javascript)).

| Subreddit | Second-hand report | Read by them |
| --- | --- | --- |
| r/typescript | [Restricted](https://www.replyhey.com/subreddits/typescript); posting your own product gets removed | 31 Aug 2026 |
| r/node | [Restricted](https://www.replyhey.com/subreddits), no detail given | 2 Oct 2026 |
| r/javascript | [Rules against excessive self-promotion, advertising and low effort](https://willitstay.com/r/javascript) | 16 Dec 2026 |
| r/webdev | [Projects on Showoff Saturday only, nothing commercial](https://okara.ai/blog/subreddits-that-allow-self-promotion); [cites the 9:1 ratio](https://prowlo.com/blog/reddit-self-promotion-rules) | Sept 2026 |
| r/opensource | [Allowed](https://www.replyhey.com/subreddits); [use the promotional flair](https://okara.ai/blog/subreddits-that-allow-self-promotion) | Sept and Oct 2026 |
| r/SideProject | Sources conflict: [no rules posted](https://prowlo.com/blog/reddit-self-promotion-rules) or [restricted](https://www.replyhey.com/subreddits) | Sept and Oct 2026 |
| r/SaaS | [One mention or three links per 60 days, affiliation disclosed](https://prowlo.com/blog/reddit-self-promotion-rules); [no AI-written text](https://okara.ai/blog/subreddits-that-allow-self-promotion) | Sept 2026 |
| r/selfhosted | [Projects under three months old go in a megathread](https://okara.ai/blog/subreddits-that-allow-self-promotion) | Sept 2026 |
| r/coolgithubprojects | [GitHub-hosted projects only](https://okara.ai/blog/subreddits-that-allow-self-promotion) | Sept 2026 |

Fit is _inference_. r/node and r/typescript hold the right people. r/opensource and r/coolgithubprojects look easier but less targeted. r/SaaS and r/SideProject lean towards founders. r/selfhosted wants finished apps, not frameworks.

The ban risk is real. Wasp's founders were banned after an early Reddit post, yet later got 263 upvotes on r/javascript and 365 on r/reactjs, more than their Hacker News launch that round ([Wasp](https://wasp.sh/blog/2022/09/29/journey-to-1000-gh-stars)).

### Product Hunt and launch sites

- Product Hunt features live products that are useful, novel, well made or creative. It doesn't feature templates or boilerplates ([featuring guidelines](https://help.producthunt.com/en/articles/9883485-product-hunt-featuring-guidelines)). Def9 would have to be shown as a framework, not a starter (_inference_).
- A relaunch needs a two-month gap and a significant update, and products on the same root domain share that gap ([relaunch rules](https://help.producthunt.com/en/articles/484934-can-i-relaunch-my-product)). Older posts quote six months.
- It rewards an audience you already have. Dub got 663 signups in a day, but started with over 25,000 email users and 15,000 stars ([Dub](https://dub.co/blog/product-hunt)). Open SaaS, from the Wasp team, got over three times more repository visitors from Hacker News than from Product Hunt ([Open SaaS](https://docs.opensaas.sh/blog/2025-05-07-you-should-still-launch-your-product-on-ph/)).
- [DevHunt](https://devhunt.org/) is for developer tools and is active, but tiny. On 22 December its weekly leader had 11 votes and most entries had 1.

I found no evidence that either site brings people who install a backend framework.

### Lists and directories

Def9's repository was created on 21 December 2026 ([GitHub API](https://api.github.com/repos/bosquejun/def9)). Version 0.1.1 reached npm on 22 December ([npm](https://registry.npmjs.org/@def9/core)). It has 0 stars, so age and star rules matter.

| List | Entry rule | State | Verdict |
| --- | --- | --- | --- |
| [Zod ecosystem](https://github.com/colinhacks/zod/blob/main/packages/docs/content/ecosystem.mdx) | Must support Zod 4; send a PR or start a discussion | [Merging, last on 4 Nov 2026](https://github.com/colinhacks/zod/commits/main/packages/docs/components/ecosystem.tsx) | **Do it.** Def9 uses Zod 4.6 |
| [Fastify ecosystem](https://github.com/fastify/fastify/blob/main/docs/Guides/Ecosystem.md) | No written criteria found | [Merging weekly, last on 18 Dec 2026](https://github.com/fastify/fastify/commits/main/docs/Guides/Ecosystem.md) | **Maybe.** See below |
| [Best of JS](https://github.com/bestofjs/bestofjs) | Suggest a project through an issue; curated, tracks stars | Active | Later, once it has stars |
| [awesome-nodejs](https://github.com/sindresorhus/awesome-nodejs/blob/main/contributing.md) | Over 30 days old, 100 stars, tested and documented; doesn't want "yet another ORM or framework" | Submissions paused because of spam | No |
| [semlinker/awesome-typescript](https://github.com/semlinker/awesome-typescript/pulls) | None written | 48 of the 50 most recently updated PRs are open; last merge found 3 Oct 2026 | Cheap, low odds |
| [dzharii/awesome-typescript](https://github.com/dzharii/awesome-typescript) | None | Archived | No |
| [awesome-zod](https://github.com/omar-dulaimi/awesome-zod) | Send a PR | 33 stars; recent PRs sit open | Skip |
| [awesome-fastify](https://github.com/israeleriston/awesome-fastify) | None | Last pushed Nov 2023 | No |
| [awesome-opensource-boilerplates](https://github.com/EinGuterWaran/awesome-opensource-boilerplates/blob/main/contributing.md) | 3 months old, 50 stars, OSI license; frameworks are out of scope | Active | Only for a separate starter repository |
| [awesome-saas-boilerplates](https://github.com/xcomptek/awesome-saas-boilerplates) | PR with a name and link | Active, 3,088 stars, sponsored | Only for a starter |
| [awesome-selfhosted](https://github.com/awesome-selfhosted/awesome-selfhosted-data/blob/master/CONTRIBUTING.md) | First release over 4 months old | Active | No. Def9 is too young until 22 April, and isn't a finished app |

The Fastify list is a judgment call. It includes [Jeasx](https://www.jeasx.dev), a framework built on Fastify. But in December a tool's author withdrew it after a maintainer said it [didn't enhance Fastify itself](https://github.com/fastify/fastify/pull/7308). Another suggested removing the Community Tools section, where Jeasx sits. `@def9/fastify` is a Def9 provider, not a Fastify plugin.

### Newsletters and podcasts

| Outlet | How to submit | Notes |
| --- | --- | --- |
| [Console.dev](https://console.dev/selection-criteria) | Email hello@console.dev | Betas must be for developers and be pre-1.0 or clearly labeled. Reviews can't be bought. [Active on 17 Dec](https://console.dev/tools). Judges docs, self-service and maintenance |
| [JavaScript Weekly and Node Weekly](https://javascriptweekly.com/llms.txt) | Email submissions@cooperpress.com with the link, why it matters, the best-fitting newsletter and your involvement | JavaScript Weekly has [over 170,000 subscribers](https://cooperpress.com/publications). Node Weekly also [takes replies](https://nodeweekly.com/issues/652) and returns on [7 January](https://nodeweekly.com/latest) |
| [Bytes](https://bytes.dev/archives/547) | No free route found | Active. Its Cool Bits section does show small open-source projects |
| [TypeScript Weekly](https://typescript-weekly.com/) | No route found; curated by Marius Schulz | I couldn't confirm it still publishes |
| [Changelog News](https://changelog.com/news/submit) | Form, needs an account; your own work is welcome, tutorials and commercial products aren't | Its [latest issue is 29 April 2026](https://changelog.com/news), so it looks paused |
| [Changelog podcasts](https://changelog.com/request) | Episode request form, needs an account | Long shot without users |
| [Sustain](https://podcast.sustainoss.org/invite) | Book a slot | Active route, but the audience is maintainers, not app builders |

None of the newsletters publishes a rule on sending the same project twice. A real release is the natural reason to write again (_inference_).

### Communities, blogs and social

- **Echo JS** is a small link site for JavaScript news. It is active, but most posts get 1 or 2 votes and it shows no rules ([front page](https://www.echojs.com/)). See the textlens account below for why it is worth a try.
- **Reactiflux Discord** allows new libraries in #i-built-this, mainly from individuals. It has little patience for people who join only to promote ([rules](https://www.reactiflux.com/promotion)). Its members use React, which suits Def9's admin more than its backend.
- **Fastify Discord** is an official community channel ([Fastify](https://fastify.dev/community/)), and **TypeScript Community** has over 48,000 members ([listing](https://discord.com/servers/typescript-community-508357248330760243)). I couldn't read either server's promotion rules without joining.
- **dev.to** removes posts made mainly for promotion or backlinks and wants substantial content ([terms](https://dev.to/terms)). AI-assisted articles must say so ([AI guidelines](https://dev.to/guidelines-for-ai-assisted-articles-on-dev)).
- **Hashnode** bans unsolicited promotion and automated content made to manipulate search ([terms](https://hashnode.com/terms)).
- **Bluesky** bans spam and disruptive repeat posting, and wants commercial content labeled ([guidelines](https://bsky.social/about/support/community-guidelines)). **X** refused automated reading, so its rules are unverified.
- **Lobsters** needs an invitation. New users can't submit their own work at all, and are "new" for 70 days. After that it must stay under a quarter of their activity ([about](https://lobste.rs/about)). An invitation this week would clear that in early March, so it is unlikely to help in time.

### GitHub

- A repository can have 20 topics, and people browse and search by topic ([docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics)).
- Explore collections are edited through pull requests to [github/explore](https://github.com/github/explore/blob/main/CONTRIBUTING.md).
- I found no official description of how Trending works. It amplifies a launch rather than starting one. Open SaaS credits it for many of its stars ([Open SaaS](https://docs.opensaas.sh/blog/2025-05-07-you-should-still-launch-your-product-on-ph/)).

## How similar launches went

**Show HN posts for TypeScript and Node web frameworks.** I searched [HN's public API](https://hn.algolia.com/api) from January 2025 to 22 December 2026 and kept 13 posts by title.

- The median was 2 points and 0 comments. Only one passed 10 points.
- The seven posted since the March 2026 restriction got 3 points or fewer.
- Close matches to Def9: [Rikta](https://news.ycombinator.com/item?id=46546247) got 2 points, [Fougere](https://news.ycombinator.com/item?id=49933826) 1, [Point0](https://news.ycombinator.com/item?id=48762158) 3 and [Keryx](https://news.ycombinator.com/item?id=47993650) 2.
- The exception was [FullSoak](https://news.ycombinator.com/item?id=43029089), with 75 points and 71 comments. Much of the thread disputed its "no build" claim. It has [235 stars](https://github.com/fullsoak/fullsoak) now.

_Representative?_ This is the best evidence here, but small. I chose the titles by hand, and removed posts may be missing. Points aren't installs. A wider third-party study of 37,622 Show HN posts from 2026 agrees: 72.9% got no comment from anyone but the author ([Ownfeed](https://ownfeed.dev/guides/show-hn-analysis-37622-posts)).

**Better Auth, 2024.** Its own [Show HN](https://news.ycombinator.com/item?id=42219837) got 10 points and no comments. Six days later a [post by another account](https://news.ycombinator.com/item?id=42272707) got 73 points and 32 comments. _Representative?_ No, it became a major project. It does show that one quiet post isn't a verdict.

**Wasp, 2020 to 2022.** Two founders got 20 points on their first Hacker News launch and 34 on the second. After joining Y Combinator they got 222 ([Wasp](https://wasp.sh/blog/2022/09/29/journey-to-1000-gh-stars)). Their tester program is closer to Def9's goal: 210 people applied and 53 finished, with a T-shirt and a 48-hour limit ([post-mortem](https://wasp.sh/blog/2022/11/16/alpha-testing-program-post-mortem)). _Representative?_ Partly. It is a full-stack framework, but older and later funded.

**textlens, a solo Node library.** In 12 days, 15 dev.to articles got 355 views and sent nobody to GitHub. Echo JS sent 18 unique visitors, and stars went from 1 to 6. Product Hunt gave 3 upvotes ([author's account](https://dev.to/ckmtools/how-i-got-6-github-stars-without-a-launch-event-4df0)). _Representative?_ Yes for a maintainer with no audience, but it is one small utility.

I found no honest account from a solo maintainer that counts running apps instead of stars.

## What stays uncertain

- Every Reddit rule, and any age or karma filter. Read each sidebar while signed in.
- Whether the maintainer's HN account can post a Show HN. Nobody publishes the bar, and the restriction could end or tighten.
- Promotion rules on the Fastify and TypeScript Discords, and on X.
- Whether TypeScript Weekly still publishes, and whether Bytes takes suggestions.
- Whether Fastify's reviewers would accept Def9.
- How many visitors become running apps. No source measures this for a framework.

## Decision table

Fit is for ten running apps, not traffic. Fit, effort and most "needed first" entries are _inference_.

| Channel | Fit | Main rule or risk | Needed first | Effort | Repeatable? |
| --- | --- | --- | --- | --- | --- |
| Direct invitations to testers | High | Don't mass-message | Proven install, feedback form | High per person | Yes |
| Show HN | High | Restricted for new accounts; no vote requests or AI text | HN history, proven install, a day to reply | High | A few times if unnoticed; about a year if noticed |
| Console.dev beta | High | Must be a pre-release | Proven install, good docs | Low | Not stated; ends at stable |
| r/node, r/typescript | High | Reported as restricted; removal or ban | Account history, sidebar read | Medium | Rarely |
| Node Weekly, JavaScript Weekly | Medium to high | Editor's choice | Proven install, a notable release | Low | With real news |
| Zod ecosystem | Medium | Must support Zod 4 | Clear README | Low | Once, then permanent |
| Fastify Discord | Medium | Rules unread | Real participation | Medium | Yes, as a member |
| Fastify ecosystem | Medium | May not count as extending Fastify | Clear README | Low | Once, then permanent |
| r/webdev, r/javascript | Medium | Saturday only, or limits on self-promotion (unverified) | Account history | Medium | Occasionally |
| Echo JS | Low to medium | No rules shown | A good article | Low | Per article |
| GitHub topics | Low to medium | 20 topics | Nothing | Very low | Permanent |
| r/opensource, r/coolgithubprojects | Low to medium | Flair or GitHub only (unverified) | README | Low | Occasionally |
| dev.to, Hashnode | Low | No pure promotion; disclose AI help on dev.to | A useful tutorial | Medium | Yes |
| X, Bluesky | Low without followers | No spam | Short demo | Low, ongoing | Yes |
| Reactiflux | Low to medium | Don't join only to promote | Admin demo | Low | Per project |
| Product Hunt | Low | No boilerplates; two-month gap | Audience, visuals | High | With a major update |
| DevHunt | Low | Tiny votes | Logo, short text | Low | Unknown |
| Podcasts | Low now | Need a story | Users | Medium | Later |
| Awesome lists | Low now | Paused, stalled or out of scope | 50 to 100 stars, 3 months | Low | Later |

## Suggested order (inference)

1. **Now to mid-January: prove the install.** Watch three to five developers who haven't seen Def9 go from the npm command to a running app. Fix what stops them. Meanwhile, take part on HN, Reddit and the Fastify Discord without linking to Def9.
2. **Mid-January: quiet, permanent listings.** Set GitHub topics, a description and the right homepage. Send the Zod pull request, then ask about the Fastify list.
3. **Late January: small, forgiving channels.** Publish one useful technical article and share it on Echo JS, dev.to and social accounts. Try r/opensource if its sidebar allows it. Invite readers to a small tester round.
4. **February: the well-matched newsletters.** Email Console.dev, then Cooperpress with a notable release.
5. **Late February to early March: Show HN,** if the account isn't blocked and strangers install without help. Post when the maintainer has a free day. If it gets no attention, email the moderators about the second-chance pool.
6. **March: one post each to r/node and r/typescript,** if their rules allow it, using what earlier testers said. Leave time to help people finish before 31 March.
7. **After March: Product Hunt, podcasts and awesome lists.**

Wasp's program finished about one in four applicants, with a reward. At that rate, ten finished apps would need about 40 people who start. Treat this as a rough guide, because the task and the incentive differ.

## Hold back until the install is proven

| Channel | Why it is close to one shot |
| --- | --- |
| Show HN | A post that gets attention blocks a repeat for about a year |
| Console.dev | A likely single review, and only while Def9 is a preview |
| Node Weekly, JavaScript Weekly | One editor chooses for both, and a second pitch needs real news |
| r/node, r/typescript | A removal or ban costs the account, not just the post |
| Product Hunt | Two-month gap plus a significant update |

Suggested gate (_inference_): five developers in a row, on macOS, Linux and Windows, reach a running app from the public docs without help.

## Assets a launch would need

I checked the repository and GitHub's API on 22 December 2026.

**Missing now**

- GitHub topics and description. Neither is set.
- The right homepage. GitHub links to `def9.vercel.app`, not `def9.dev`.
- `keywords` in the npm packages. None has any.
- A picture in the README. It has no images.
- A place for questions. GitHub Discussions is off.
- Contribution guide, code of conduct and issue templates. GitHub's community profile finds only a license and README.

**To make**

- A timed, tested install path from an empty folder to a running app.
- A 60 to 90 second recording of that path, ending in the admin.
- A hosted demo or a clear reason there isn't one.
- One sentence saying what Def9 is, without claims readers can pick apart.
- An honest comparison with Better Auth plus a framework, Wasp, NestJS and AdonisJS.
- A limits page: preview status, SQLite only, Node 24 or newer, one maintainer.
- A straight answer on how AI was used to build it.
- One technical article worth reading even without installing Def9.
- A short form or issue template for testers: got it running, where it stuck, would you use it.
- A way to count running apps that relies on people telling you, not hidden tracking.
- Accounts with real history on HN and Reddit.
