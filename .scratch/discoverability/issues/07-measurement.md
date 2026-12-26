# How we measure progress

Type: grilling
Status: resolved
Blocked by: 01, 05

## Question

How do we count the ten developers, and which early signals do we watch until then?

Decide what counts as "running a Def9 app", how developers tell us, which fixed prompts we ask ChatGPT, Claude, Perplexity and Google, how often, who runs them and where results are kept. Decide whether the docs site gets visitor analytics, which it doesn't have today.

Google Search Console is the only search engine tool in use. Take the first reading here: whether it accepted the sitemap, how many of the listed pages are indexed, and which searches show the site. The [search demand research](01-search-demand.md) links to 20 candidate prompts.

## Answer

Decided by the developer on 22 December 2026.

- **One of the ten** is someone who doesn't work on Def9, followed the public docs, has an app that starts, and created its first admin account. Note separately how many go on to build a module of their own.
- **How they tell us:** Def9 reports no usage, so we ask. (Changed on 26 December 2026: it collects [anonymous usage](../../../docs/def9/telemetry.md). That can't say who someone is, so we still ask.) A pinned discussion, "What are you building with Def9?", is linked from the end of the install page and from one line that `def9 create` prints. We count only the people we hear from.
- **Visitors:** keep Cloudflare Web Analytics, and say so in one line on the site. It was already on when we checked, though this ticket says there was nothing. It uses no cookies. By default it leaves out visitors from the EU, and that stays, so it shows a trend and not a total. It keeps six months of data.
- **AI answers:** ask the six questions in [the progress file](../progress.md) once a month, starting in December 2026. Claude runs them in Claude. The developer runs them in ChatGPT, Perplexity and Google, in new chats. Five questions match the five pages, and the sixth checks the facts about Def9.
- **The record:** write the numbers in that file every two weeks, because GitHub deletes traffic data after 14 days. A script collects the GitHub and npm numbers. The file is public and never names people. npm downloads are a weak signal, because they include bots and mirrors.
- **Checkpoints:** three developers by 31 January 2027, six by 28 February and ten by 31 March. After a miss, spend the next two weeks inviting and helping people directly, not on more pages or posts.

The first Search Console reading waits for the developer, who is the only one who can see it.
