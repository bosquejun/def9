# How developers look for something like Def9

Researched 22 December 2026.

## Answer

- **People search with old words.** They ask for a "SaaS boilerplate", a "starter kit", "Laravel or Rails for JavaScript", or an "admin panel". I found almost nobody asking for a "modular framework" or a "Zod contract".
- **Def9 is not in the answers yet.** None of my 28 unbranded searches named it. Three branded searches didn't find it either, even by its exact package name.
- **The clearest gap is auth screens.** Better Auth owns the auth question, but its admin and organization plugins ship no screens. Search suggestions show people looking for them.
- **The idea is not unique.** Wasp wrote in June 2026 that JavaScript can't ship a full-stack module, and BTST already sells itself as installable full-stack features.
- **Vendors write most of the pages that show up.** Encore, Wasp, TurboStarter, supastarter and MakerKit rank with their own comparison articles.

## How I checked

- **Web searches.** 31 searches with a US-only search tool. It returns links plus a short answer written by a model from those links. That makes it a stand-in for an AI assistant, not a measurement of ChatGPT, Perplexity, Google or Google's AI answers.
- **Real wording.** Hacker News and Stack Overflow through their public APIs, GitHub discussions, and DuckDuckGo's search suggestions.
- **Projects.** Each project's own docs or README.
- **Not covered.** Reddit blocks this tool, so there is no Reddit evidence here. I have no search volumes, and suggestions only show that a phrase is searched, not how often.

Each section says whether it is an **observation** or an **inference**.

## 1. The wording people use

Observation. "Suggested" means DuckDuckGo offered the phrase when I typed the start of it, for example [its suggestions for "saas boilerplate"](https://duckduckgo.com/ac/?q=saas+boilerplate&type=list).

### Boilerplate or starter kit

The best-supported wording.

- Suggested: "saas boilerplate github", "next.js saas boilerplate", "laravel saas starter kit", "nextjs saas starter".
- [What's the best SaaS starter kit?](https://news.ycombinator.com/item?id=28774647) (2021, 110 points)
- [Ask HN: Best SaaS Boilerplate?](https://news.ycombinator.com/item?id=30807759) (2022). It asks for accounts with several roles and members, plus Stripe.
- [What's the best SaaS starter kit for indie makers?](https://news.ycombinator.com/item?id=39702411) (2024)
- [What are some good modern SaaS starter boilerplates?](https://news.ycombinator.com/item?id=41521485) (2024). It lists sign-up, login and roles as what every project needs.

### "Laravel, Rails or Django for JavaScript"

People describe the wish by naming another language's framework.

- [Why is there no Django/Rails equivalent in JavaScript world?](https://news.ycombinator.com/item?id=28861970) (2021, 82 comments). Django's admin comes up as something people miss in Node.
- [Are there Node.js frameworks with scope similar to Django?](https://news.ycombinator.com/item?id=26666247) (2021)
- [Why Don't We Have a Laravel for JavaScript?](https://news.ycombinator.com/item?id=40480762) (2024)
- [Returning to Rails in 2026](https://news.ycombinator.com/item?id=47347064) (373 points). Commenters point TypeScript users to AdonisJS, NestJS and Wasp.

### TypeScript backend framework

- Suggested: "best typescript backend framework", "nestjs alternatives", "adonisjs vs nestjs", "adonisjs sqlite".
- "modular monolith nodejs" got no suggestions. The one Hacker News post I found on [modular monoliths in TypeScript](https://news.ycombinator.com/item?id=46742057) got 1 point.

### Add auth, teams or roles

- Suggested: "better auth admin dashboard", "better auth admin ui", "better auth admin plugin", "better auth organizations", "fastify auth".
- [better auth admin dashboard](https://github.com/better-auth/better-auth/discussions/7545) (GitHub, January 2026)
- [Multi tenancy and multi tier organisations](https://github.com/better-auth/better-auth/discussions/8504) (GitHub, March 2026)
- [From Supabase to Clerk to Better Auth](https://news.ycombinator.com/item?id=48038827) (2026, 304 points)

### Admin panel

- Suggested: "node js admin panel", "django admin panel".
- [Admin panel for Node.js and Mongoose](https://stackoverflow.com/questions/11409819/admin-panel-for-node-js-and-mongoose) (Stack Overflow, about 58,000 views, asked in 2012)
- [Can we have an admin panel like in Django?](https://github.com/orgs/adonisjs/discussions/5132) (AdonisJS, July 2026)

### Multi-tenant apps

- [How to develop a multi-tenant application with Node.js?](https://stackoverflow.com/questions/13980422/how-to-develop-a-multi-tenant-application-with-node-js-express-js) (about 11,000 views, 2012)
- "multi tenant sqlite" got no suggestions, but it does return [articles about it](https://dev.to/helperx/sqlite-in-production-why-we-chose-it-over-postgres-for-a-multi-tenant-saas-44n8). SQLite looks like a detail people check, not where they start.

### Typed API client

- [Share types between client and server](https://stackoverflow.com/questions/65045106/share-types-between-client-and-server) (about 27,000 views, 2020)
- [Sharing Zod inferred types between frontend and backend](https://stackoverflow.com/questions/77159979/sharing-zod-inferred-types-between-frontend-and-backend) (2023)
- Suggested: "type safe api". "Contract-first" is the word library authors use, for example [oRPC](https://github.com/middleapi/orpc).

### "Alternative to" searches

- Suggested: "nestjs alternatives", "supabase alternative self hosted", "supabase alternative open source", "supabase alternative reddit".
- "shipfast alternative" got no suggestions, but many vendors write pages for it.

## 2. What the answers named

Observation from my searches. The question is shortened.

| Question | Named in the answer | Who wrote the linked pages |
| --- | --- | --- |
| Best TypeScript SaaS starter kit | TurboStarter, MakerKit, supastarter, Open SaaS, ixartz | Kit vendors, DEV posts, directories, GitHub |
| ShipFast alternative | Open SaaS, ShipFree, ixartz, Vercel's starter | Kit vendors, SourceForge, Indie Hackers |
| Instead of a boilerplate | MakerKit, next-forge, or "add one library per feature" | SourceForge, AlternativeTo, Lovable |
| Laravel for TypeScript | AdonisJS, Wasp | Wasp, DEV, freeCodeCamp |
| Batteries-included backend | AdonisJS, NestJS, FoalTS, Encore | Encore (10 of 19 links) |
| NestJS alternatives | Hono, Encore, Fastify, Elysia | Encore (14 of 19 links) |
| Framework for coding agents | Encore, Next.js, TanStack Start | Encore (12 of 20 links), supastarter |
| Installable full-stack modules | rt-stack, Wasp's article, Modelence | GitHub READMEs, Wasp |
| npm features like Rails engines | BTST, irwin-cli, Kirimase, Wasp's article | GitHub READMEs, Wasp |
| Teams in Fastify or Express | Better Auth, small Fastify starters, Encore's tutorial | Encore, GitHub, MakerKit docs |
| Admin panel for a TypeScript API | AdminJS, KeystoneJS, Refine, React Admin | GitHub, npm, Jet Admin |
| Auth, admin and SQLite for one developer | bknd, vobase, TspoonBase, Better Auth | GitHub READMEs and copies of them |
| PocketBase alternative in TypeScript | TspoonBase, TrailBase, bknd, Convex | Directories, Encore, GitHub |
| One Zod schema for API, client and admin | No framework; Drizzle, Hono and Hey API as parts | DEV, freeCodeCamp |

Three details matter:

- For the Zod question, the answer said it found no single framework that covers all four outputs. Def9 takes the API, client, [table columns](https://def9.dev/docs/models) and [admin pages](https://def9.dev/docs/admin/screens) from one contract.
- Searching "Def9" alone returned pages about the number 9 and a maths library.
- Answers can be out of date. One said vobase uses a single SQLite file; [its README](https://github.com/voltade/vobase) now says PostgreSQL.

## 3. Prompts to check regularly

Prompts 1 to 15 match a search I ran in the same or similar words, so the baseline for each is "Def9 not named". Prompt 16 has the same baseline. I didn't run 17 to 20.

| # | Prompt | Intent |
| --- | --- | --- |
| 1 | What's the best open-source TypeScript SaaS starter kit? | Starter kit |
| 2 | What should I use instead of a SaaS boilerplate for a TypeScript app? | Leaving boilerplates |
| 3 | What's a free, open-source alternative to ShipFast? | Alternative to |
| 4 | Is there a Laravel or Rails for TypeScript? | Full framework |
| 5 | Which batteries-included TypeScript backend frameworks are there? | Backend framework |
| 6 | What's a good NestJS alternative for a solo developer? | Alternative to |
| 7 | How do I add teams and member invitations to my Fastify app? | Add teams |
| 8 | What gives me auth, organizations and an admin UI, self-hosted, in TypeScript? | Add auth and admin |
| 9 | Is there a Django-style admin for a TypeScript API? | Admin panel |
| 10 | Which admin panel works with Fastify? | Admin panel |
| 11 | Which TypeScript framework lets me install auth and admin as npm packages? | Installable modules |
| 12 | How do I build a multi-tenant SaaS on SQLite with Node? | Multi-tenant SQLite |
| 13 | Is there a PocketBase alternative written in TypeScript? | Alternative to |
| 14 | How do I get a REST API, validation and a typed client from one Zod schema? | Typed API |
| 15 | Which TypeScript framework works best with Claude Code or Cursor? | Coding agents |
| 16 | What is Def9? | Branded: recognition |
| 17 | How is Def9 different from Wasp? | Branded: comparison |
| 18 | Should I use Def9 or Better Auth? | Branded: comparison |
| 19 | Is Def9 ready for production, and which databases does it support? | Branded: accuracy |
| 20 | How do I add organizations to a Def9 app? | Branded: docs are read |

For each run, record whether Def9 is named, whether the facts are right, which projects are named, and which pages are cited. Use a fresh session each time, because answers vary.

## 4. Projects Def9 will be compared with

Facts come from each project's own pages. The Def9 side comes from [its docs](https://def9.dev/docs).

### Closest

| Project | Difference |
| --- | --- |
| [Wasp](https://wasp.sh/docs) and [Open SaaS](https://docs.opensaas.sh/) | Wasp compiles a spec file into a React, Node and Prisma app. It allows [SQLite only in development](https://wasp.sh/docs/data-model/databases). Open SaaS is a template, and its docs [advise against updating](https://docs.opensaas.sh/guides/updating-opensaas/) an app made from it. Def9 modules are updated as packages and run on SQLite in production. |
| [MakerKit](https://makerkit.dev/docs/next-supabase-turbo/installation/updating-codebase), supastarter, TurboStarter | You own a copy of the code. MakerKit customers get updates by merging its Git repository into theirs. I checked this only for MakerKit. |
| [Better Auth](https://better-auth.com/docs/plugins/organization) | An auth library with organization and [admin](https://better-auth.com/docs/plugins/admin) plugins. Their pages describe API and client functions, no ready-made screens, and no scoping of your own tables. Def9 brings admin screens and keeps each organization's records apart. Better Auth [joined Vercel](https://better-auth.com/blog/better-auth-joins-vercel) in July 2026. |
| [BTST](https://github.com/better-stack-ai/better-stack) (`@btst/stack`) | Installs features such as a blog, CRM and helpdesk into an existing Next.js, React Router or TanStack Start app. You bring your own auth, and its README mentions no organizations or admin. Def9 is a backend with auth, teams and an admin, and doesn't need a React framework. |

### Likely

| Project | Difference |
| --- | --- |
| [AdonisJS](https://docs.adonisjs.com/faqs) | A full framework with its own ORM, which supports [five SQL databases](https://lucid.adonisjs.com/docs/introduction). Its FAQ mentions no teams or admin panel. |
| [NestJS](https://docs.nestjs.com/modules) | Its modules organize code you write. The modules page lists no ready-made auth, teams or admin features. |
| [Payload](https://payloadcms.com/docs/getting-started/what-is-payload) | Built on Next.js, with a generated admin, auth and access control. It [supports SQLite](https://payloadcms.com/docs/database/sqlite), but doesn't recommend transactions there. Def9 runs on Fastify. |
| [AdminJS](https://docs.adminjs.co/) | Adds an admin to an app you have, [Fastify included](https://docs.adminjs.co/installation/plugins/fastify). You write the sign-in check yourself. The repository was [last pushed in July 2025](https://github.com/SoftwareBrothers/adminjs). |
| [Encore](https://encore.dev/docs/ts) | Declares cloud infrastructure, such as Postgres and queues, in TypeScript. Its overview mentions no user accounts, teams or app admin. |
| [PocketBase](https://pocketbase.io/docs/) and [bknd](https://github.com/bknd-io/bknd) | Ready-made backends with auth and an admin UI. Both run on SQLite; bknd also runs on Postgres. PocketBase is extended in Go or JavaScript. |

### Leave out for now

- **RedwoodSDK** is [a React framework for Cloudflare](https://docs.rwsdk.com/). It only turned up when I named it or searched for RedwoodJS replacements.
- **Convex** came up once, as a PocketBase alternative. Its [components](https://docs.convex.dev/components) are a similar idea, installed from npm with their own tables, but they only run on Convex.
- **Medusa** never came up unprompted. Its [plugins](https://docs.medusajs.com/learn/fundamentals/plugins) bundle modules, API routes and admin extensions, so it is a good example of the pattern, for commerce.

## 5. Which pages get linked

Observation.

1. **Vendor comparison articles.** The most common type for framework questions. Encore's [sitemap](https://encore.dev/sitemap.xml) lists over 1,000 articles, and [its 2026 framework list](https://encore.dev/articles/best-typescript-backend-frameworks-2026) puts Encore first. Such pages have a ranked list, a table, questions with answers, and a recent date.
2. **One strong page on an exact phrase.** Wasp's [Laravel for JavaScript](https://wasp.sh/resources/2026/09/09/laravel-for-javascript-2026) was the first link for that search. It says when AdonisJS is the better choice.
3. **GitHub READMEs.** These carried the narrow questions. Tiny projects appeared when the README used the same words as the question; [TypeBeam](https://github.com/typebeam/typebeam) has one star and showed up twice.
4. **npm pages and README copies** on unpkg, jsDelivr and Socket. bknd's README appeared through several of these at once.
5. **DEV posts,** often by vendors. [This list of free boilerplates](https://dev.to/royce_fabbd83cb268312e928/best-free-open-source-saas-boilerplates-2026-27b3) came from a boilerplate directory.
6. **Directories,** such as [AlternativeTo](https://alternativeto.net/software/wasp), [SourceForge](https://sourceforge.net/software/product/Wasp/alternatives) and Slashdot, for "alternative to" searches.
7. **Tutorials for one task,** such as Encore's [team invitations](https://encore.dev/articles/team-invitations-backend), which ranked for a Fastify question.

Def9's own pages today:

- The site is live and has `robots.txt`, `sitemap.xml` and [`llms.txt`](https://def9.dev/llms.txt).
- The [GitHub repository](https://github.com/bosquejun/def9) has no description and no topics.
- The five npm packages I checked have no keywords, and their homepage links to GitHub, not def9.dev.
- "Boilerplate" appears in one docs page, [What is Def9?](https://def9.dev/docs). "Starter kit" and "alternative" appear in none, and no page compares Def9 with another project.

## 6. What this suggests

Everything here is **inference**.

### Positioning

- **Say "full-stack modules you install" and explain it with words people know.** For example, "auth, teams and an admin as npm packages, instead of a boilerplate". Keep the Zod contract as the reason it works, not the headline.
- **Lead with updates.** Boilerplates are copies; Def9 modules are packages. Open SaaS and MakerKit describe the problem in their own docs, so this contrast is easy to prove.
- **Don't call Def9 a SaaS starter kit.** People asking for one often expect payments and email, and [Def9 has neither yet](https://def9.dev/docs/roadmap), nor Google or GitHub sign-in. "Instead of a boilerplate" is honest today.
- **Don't claim to be the only one.** BTST uses almost the same sentence. The difference to state is auth, organizations and admin working together, on your own Fastify server.
- **Always write "Def9 TypeScript framework" near the name.** The name alone is read as a number.

### Content, in order

1. **Fix the listings.** Add a repository description and topics, npm keywords, and def9.dev as the packages' homepage. It's cheap, and READMEs and npm pages carried the narrow questions.
2. **Write "Def9 or a SaaS boilerplate".** It's the strongest wording with the clearest difference.
3. **Write task pages in the question's words:** teams and invitations in Fastify, an admin panel for a TypeScript API, and multi-tenant data on SQLite. The answers here were weak.
4. **Write fair comparisons** with Wasp and Better Auth first, then AdonisJS. Say when the other project is the better choice.
5. **Skip "best TypeScript framework" lists for now.** Encore fills those results, and a new project ranking itself first won't be believed.
6. **Get mentioned elsewhere.** A Show HN post, a DEV article and AlternativeTo entries match the sources that were linked.

## Still uncertain

- **What ChatGPT, Perplexity and Google really answer.** Run the 20 prompts by hand once for a true baseline.
- **How often anyone searches these phrases.** Google Search Console will show it for def9.dev once pages are indexed.
- **What Reddit says.** Check r/node, r/SaaS and r/typescript by hand.
- **Why the branded searches failed.** Def9 may be too new, or missing from this tool's index only. Check Google and Bing.
- **Age of the evidence.** Several Stack Overflow and Hacker News threads are from 2012 to 2022. The wording has lasted, but the projects people recommend have changed.
