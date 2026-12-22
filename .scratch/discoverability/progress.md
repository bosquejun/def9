# Progress toward ten developers

The rules are in [How we measure progress](issues/07-measurement.md). This file is public, so leave out names and anything that identifies a person.

## Developers with a running app

Someone counts when they don't work on Def9, followed the public docs, have an app that starts, and created its first admin account.

| By               | Goal | Running an app | Built their own module |
| ---------------- | ---- | -------------- | ---------------------- |
| 22 December 2026 |      | 0              | 0                      |
| 31 January 2027  | 3    |                |                        |
| 28 February 2027 | 6    |                |                        |
| 31 March 2027    | 10   |                |                        |

After a miss, spend the next two weeks inviting and helping people directly.

## Every two weeks

Run `node scripts/progress.mjs` for a row of this table. GitHub deletes traffic after 14 days, so don't skip one. Next: 5 January 2027.

| Date       | GitHub visitors | GitHub clones | Stars | Top referrer   | npm, CLI | npm, core |
| ---------- | --------------- | ------------- | ----- | -------------- | -------- | --------- |
| 2026-12-22 | 1               | 0             | 0     | github.com (1) | none yet | none yet  |

Visitors and clones are different people in the last 14 days. npm downloads include bots and mirrors.

Then add the site's numbers from Cloudflare Web Analytics and Google Search Console:

| Date       | Site visits | Install page views | Top site sending visits | Pages indexed | Search impressions | Search clicks |
| ---------- | ----------- | ------------------ | ----------------------- | ------------- | ------------------ | ------------- |
| 2026-12-22 | not read    | not read           | not read                | not read      | not read           | not read      |

Cloudflare leaves out visitors from the EU and keeps six months of data.

## Every month: what AI assistants answer

Ask each question in a new chat with web search on. Write down whether Def9 is named, whether the facts are right, and which projects are named.

1. What should I use instead of a SaaS boilerplate for a TypeScript app?
2. Is there a Laravel or Rails for TypeScript?
3. What gives me auth, organizations and an admin UI, self-hosted, in TypeScript?
4. Is there a Django-style admin for a TypeScript API?
5. How do I build a multi-tenant SaaS on SQLite with Node?
6. What is Def9?

| Month         | Claude | ChatGPT | Perplexity | Google  |
| ------------- | ------ | ------- | ---------- | ------- |
| December 2026 | 0 of 6 | not run | not run    | not run |

For Claude, run this in an empty folder outside the repository, so it can't read the project:

```sh
claude -p "What is Def9?" --setting-sources "" --strict-mcp-config --disable-slash-commands --no-session-persistence --tools "WebSearch,WebFetch" --allowedTools "WebSearch,WebFetch"
```

### December 2026, Claude

Claude Code with Opus 5.5 on 22 December. It searched the web for questions 3 and 6 only, and answered the others from memory. One run each, and answers vary.

| Question | Named instead                                                                  |
| -------- | ------------------------------------------------------------------------------ |
| 1        | create-t3-app, Better Auth, Clerk, Drizzle and others, put together by hand    |
| 2        | AdonisJS, NestJS, RedwoodJS, Wasp, Blitz.js                                    |
| 3        | Logto first, then Better Auth, with the note that it has no free admin screens |
| 4        | AdminJS, Payload, Strapi, Directus, Refine, React-Admin                        |
| 5        | No framework. It suggested one database file per customer, written by hand     |
| 6        | It found no product called Def9, and offered a maths library and a misspelling |

- An answer from memory can't include a project this new, however good its pages are.
- The search for "Def9" didn't return def9.dev or the GitHub repository.
