# What gets docs crawled and cited in late 2026

Researched on 22 December 2026 for def9.dev. Nothing on the site was changed.

## The answer

**Being cited starts with being indexed.** Google, OpenAI and Anthropic each say a page must be open to their search crawler, and Perplexity asks for the same. Google adds that its AI answers need [nothing beyond normal search eligibility](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). No study we found shows a file, tag or markup that raises citations on its own.

**def9.dev already does the hard part.** It serves full HTML without JavaScript, allows every crawler, and sets canonical URLs. What's missing is mostly plumbing:

1. Nothing we could see shows the site has been submitted to Google or Bing. This matters most for a new domain, and only the owner can check it.
2. `def9.vercel.app` serves a full second copy, and the GitHub repository's website link points at that copy.
3. The sitemap has no `lastmod`, which Google and Bing both say they use.
4. `/docs/install.md` is a 404. On the largest set of docs traffic we found, that form of URL is the most common machine-readable request.

**llms.txt and Markdown copies are for coding agents, not for search.** Keep them for people using Claude Code or Cursor. Don't expect them to win citations.

**Structured data and FAQ markup don't raise AI citations** in the best test available. Google stopped showing FAQ rich results on 7 May 2026.

## What def9.dev serves today

Checked with read-only requests on 22 December 2026, and in the code at commit `2d8b946`.

| Check | Result |
| --- | --- |
| `robots.txt` | Allows everything and names the sitemap. Cloudflare has added nothing to it. |
| Sitemap | 73 URLs, no `lastmod`. |
| `/docs/install` as GPTBot, OAI-SearchBot, ClaudeBot, Claude-User, PerplexityBot, ChatGPT-User, CCBot and bingbot | 200 and the same HTML for all. These were our requests with a borrowed user agent, so they don't prove that real bots, which Cloudflare checks by IP address, get through. |
| HTML | Content is in the first response. The install page is 199 KB of HTML and 2.2 KB of Markdown. |
| `/docs/install.md` | 404. The copy is at `/llms.mdx/docs/install.md`, served as `text/markdown`, with no canonical header. |
| `Accept: text/markdown` | Returns HTML. |
| `<link rel="alternate" type="text/markdown">` | Present, and points at the `/llms.mdx/` address. |
| `llms.txt`, `llms-full.txt` | Both 200. The full file is 177 KB. |
| JSON-LD | `WebSite` and `SoftwareSourceCode` on every page we checked. Docs pages add `TechArticle` and `BreadcrumbList`. `FAQPage` applies to one page, `(guide)/index.mdx`. No dates, author or `codeRepository`. |
| Visible "last updated" date | None. |
| `def9.vercel.app` | 200 with the whole site. Its canonical tag points at def9.dev. |
| `www.def9.dev`, `http://` | 308 to `https://def9.dev`. |
| Links in | The GitHub "website" field is `https://def9.vercel.app`. The npm homepage for `@def9/core` is still the GitHub README. `main` now sets it to def9.dev, so the next release should fix it. |

The site is very new: the GitHub repository was created on 21 December and `@def9/core` on 22 December. Our search tool returned no result for it. That tool isn't Google or Bing, so this only suggests it isn't indexed yet.

## Crawlers

"Runs JavaScript" comes from the vendor where it says so. Otherwise it comes from [Vercel and MERJ's log study](https://vercel.com/blog/the-rise-of-the-ai-crawler) of December 2024, which is two years old and from a company that sells server rendering. def9.dev is static, so this column carries no risk for us.

| Vendor | User agent | Controls | Obeys `robots.txt` | Runs JavaScript |
| --- | --- | --- | --- | --- |
| [OpenAI](https://developers.openai.com/api/docs/bots) | `OAI-SearchBot` | ChatGPT search. Opted-out sites aren't shown in its answers. | Yes | No (study) |
| | `GPTBot` | Training | Yes | No (study) |
| | `ChatGPT-User` | Live fetch for a user | May not | No (study) |
| [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) | `Claude-SearchBot` | Search index | Yes | Not documented |
| | `ClaudeBot` | Training | Yes | No (study) |
| | `Claude-User` | Live fetch. [Claude Code's fetch tool](https://code.claude.com/docs/en/tools-reference) uses a user agent that starts with this. | Yes | Not documented |
| [Perplexity](https://docs.perplexity.ai/guides/bots) | `PerplexityBot` | Search index, not training | Yes | No (study) |
| | `Perplexity-User` | Live fetch | Generally ignores it | Not documented |
| Google | `Googlebot` | Search, AI Overviews and AI Mode | [Yes](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers) | [Yes](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) |
| | [`Google-Extended`](https://developers.google.com/crawling/docs/google-extended) | A `robots.txt` token, not a crawler. Gemini training, and grounding outside Search. No effect on Search. | Yes | Not a crawler |
| | [`Google-Agent`](https://developers.google.com/crawling/docs/crawlers-fetchers/google-user-triggered-fetchers) | Agents acting for a user | Generally ignores it | Not checked |
| Microsoft | `bingbot` | Bing and Copilot. Also training, unless [opted out](https://blogs.bing.com/search/2026/10/your-content-your-choice-clearer-preferences-for-training-and-grounding/). | Yes | [Yes](https://blogs.bing.com/webmaster/october-2019/The-new-evergreen-Bingbot-simplifying-SEO-by-leveraging-Microsoft-Edge) |
| [Apple](https://support.apple.com/en-us/119829) | `Applebot` | Siri, Spotlight and Safari. Follows Googlebot's rules if it has none of its own. | Yes | May render |
| | `Applebot-Extended` | A token for training only | Yes | Not a crawler |
| [Common Crawl](https://commoncrawl.org/ccbot) | `CCBot` | An open dataset that anyone can use, including to train models (inference) | Yes | No (study) |
| [Meta](https://developers.facebook.com/docs/sharing/webmasters/web-crawlers) | `Meta-WebIndexer` | AI search | Yes | Not documented |
| | `Meta-ExternalAgent` | Training and indexing | Yes | No (study) |
| [Amazon](https://developer.amazon.com/amazonbot) | `Amzn-SearchBot`, `Amazonbot`, `Amzn-User` | Search, products and training, live fetch | Yes, except that `Amzn-User` may not | Not documented |
| [DuckDuckGo](https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot) | `DuckAssistBot` | Live fetch for AI answers, not training | Yes | Not documented |
| [Mistral](https://docs.mistral.ai/robots) | `MistralAI-Index`, `-Training`, `-User` | Search, training, live fetch | Yes for training; not checked for the others | Not documented |

What follows from this:

- One `Allow: /` for `*` covers all of them. Naming each bot adds nothing while we allow everything (inference).
- Training and search are separate choices at OpenAI, Anthropic, Google, Apple, Amazon and Mistral. Blocking training wouldn't cost search visibility there. A new, unknown framework probably wants to be in training data (inference).
- A shared `robots.txt` token for refusing training is due in 2027 from [Google](https://developers.google.com/search/blog/2026/10/ai-training-control) and [Microsoft](https://blogs.bing.com/search/2026/10/your-content-your-choice-clearer-preferences-for-training-and-grounding/). Saying nothing means allowed at Microsoft. We need no change.

**AI crawlers read less of a site than Google does.** A [December 2026 preprint](https://arxiv.org/abs/2612.05157) covered 2,677 sites. Within 30 days, AI search crawlers fetched 28 to 47% of a site's new pages, and Googlebot 80 to 97%. They favor the pages Googlebot fetches most. A [companion paper](https://arxiv.org/abs/2612.02670) found that OpenAI's search crawler takes about 28 days to return to a page, against 13 for Googlebot. The authors work for Prerender, which sells server rendering, and they declare the conflict. The sites are its customers, not the whole web.

### Cloudflare

- Since 15 September 2026, a new domain **without ads** [starts with search, training and agents all allowed](https://blog.cloudflare.com/accountable-mixed-use-ai-crawlers/). A new domain with ads gets training refused and agents blocked on pages with ads. The [settings page](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/) also gives "allow" as the default.
- The risk is an old or mistaken "Block" on training. That setting [stops Googlebot and Bingbot too](https://blog.cloudflare.com/accountable-mixed-use-ai-crawlers/), because they serve both purposes.
- We saw no sign of blocking. Only the dashboard can confirm it: Security, Settings, Bot traffic.

## llms.txt and llms-full.txt

| Who | What they say |
| --- | --- |
| Google Search | [Ignores it](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). It neither helps nor hurts. |
| Chrome Lighthouse | Has an [audit for it](https://developer.chrome.com/docs/lighthouse/agentic-browsing/llms-txt), and calls the file optional. The audit checks that the file loads, not that anything reads it. |
| OpenAI, Anthropic, Perplexity | We found no statement that they read it on other people's sites. Their crawler pages don't mention it. Anthropic publishes one [for its own docs](https://code.claude.com/docs/llms.txt). |

Measured evidence:

- [Ahrefs, June 2026](https://ahrefs.com/blog/llmstxt-study/): of about 38,000 sites with the file, 97% had no request for it in a month. AI search crawlers made 1.1% of the requests that did arrive. Agents made 10.5%, and Claude Code was among the largest AI readers.
- [SE Ranking](https://seranking.com/blog/llms-txt/): across nearly 300,000 domains, no link between having the file and being cited.
- [Dries Buytaert](https://dri.es/node/6121), on his own site's logs: 52 requests in a month, all from SEO tools.
- [Mintlify, July 2026](https://mintlify.com/blog/state-of-docs-traffic): in 2,400 runs with Claude Code and Codex over 20 docs sites, linking `llms.txt` from the Markdown cut wrong-URL errors by about 90%. Mintlify hosts docs and sells this feature.
- [Cloudflare, April 2026](https://blog.cloudflare.com/agent-readiness/): an agent used 31% fewer tokens on Cloudflare's own docs, which split `llms.txt` by product, than on the average large docs site. It gives no sample size, and it's grading its own docs.
- `llms-full.txt`: the only data we found is [Mintlify and Profound, June 2025](https://www.mintlify.com/blog/how-often-do-llms-visit-llms-txt), with 25 companies over 7 days. It got a median of 79 visits, against 14 for `llms.txt`.

So the evidence says no for citations, and a modest yes for coding agents that are already on the site. Claude Code reads [the first 100,000 characters](https://code.claude.com/docs/en/tools-reference) of a page when it fetches directly, so it would see little more than half of our 177 KB full file. Single pages matter more.

## Markdown copies

**Who asks for Markdown.** [Checkly tested seven coding agents in February 2026](https://www.checklyhq.com/blog/state-of-ai-agent-content-negotation/):

| Sends `Accept: text/markdown` | Doesn't |
| --- | --- |
| Claude Code, Cursor, OpenCode | OpenAI Codex, Gemini CLI, GitHub Copilot, Windsurf |

[Claude Code's docs](https://code.claude.com/docs/en/tools-reference) confirm it. The others may have changed since February.

**How they get there.** On [Mintlify's hosted docs](https://mintlify.com/blog/state-of-docs-traffic) in July 2026, direct `.md` URLs were 54% of machine-readable requests. `Accept` negotiation was 8%, down from 25% in February.

**Who reads docs.** Mintlify's [August to November 2026 figures](https://www.mintlify.com/blog/who-reads-developer-docs) put Claude Code at 40% of agent page reads, and ChatGPT and Codex together at 37%. Agents that use `curl` are undercounted.

**It doesn't win citations or crawls:**

- [Profound](https://www.tryprofound.com/blog/does-markdown-increase-ai-bot-traffic) ran a randomized test on 381 pages over three weeks. The gain in bot visits was within noise. The test could only detect gains above 40%, and it didn't measure citations.
- [Otterly](https://otterly.ai/blog/geo-experiment-html-vs-markdown/) compared two pairs of pages on one site. The `.md` copies got 9 citations and the HTML pages 1,123. Tiny sample.
- [Buytaert](https://dri.es/node/6121) saw no AI crawler send the `Accept` header. Bots found his Markdown through `.md` URLs and the `rel="alternate"` link. That is the only evidence we found for the link tag.

**What our setup allows:**

- `.md` beside the page: Vercel applies [`rewrites` in `vercel.json` after it looks for a file](https://vercel.com/docs/project-configuration/vercel-json). No file exists at `/docs/install.md`, so a rewrite to `/llms.mdx/docs/install.md` should work (inference, not tested).
- `Accept` header: the same rule means a plain rewrite can't work here, because the HTML file at `/docs/install` wins. Fumadocs confirms that [a static export can't do it by itself](https://www.fumadocs.dev/docs/deploying/static). [Vercel's project routing rules](https://vercel.com/docs/routing/project-routing-rules) run earlier and can match a header. Routing Middleware is the other route. Either needs a test on a preview deployment.
- Cloudflare's [Markdown for Agents](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/) does it with a switch, but only on paid plans, and it converts the HTML instead of using our cleaner source.
- A Markdown copy can carry its canonical URL in [an HTTP `Link` header](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls), which Google supports for files that aren't HTML.

## Structured data

- **Google still uses** [Article, Breadcrumb and Software app](https://developers.google.com/search/docs/appearance/structured-data/search-gallery), among others. It also reads `WebSite` for the [site name](https://developers.google.com/search/docs/appearance/site-names) in results.
- **FAQ rich results are gone.** They [stopped on 7 May 2026](https://developers.google.com/search/updates), and Google removed the documentation in June. Leftover `FAQPage` markup does nothing in Google.
- **AI answers don't need it.** Google says there is [no special markup to add](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).
- **Bing's position is less clear.** Microsoft's advertising blog [recommends schema for AI answers](https://about.ads.microsoft.com/en/blog/post/october-2025/optimizing-your-content-for-inclusion-in-ai-search-answers) and gives no data. Our tools couldn't read Bing's own guidelines page, so we can't list the types it uses.

[Ahrefs, May 2026](https://ahrefs.com/blog/schema-ai-citations/) is the best test. It followed 1,885 pages that added JSON-LD, against matched pages that didn't. Citations moved +2.4% in AI Mode and +2.2% in ChatGPT, both within noise, and -4.6% in AI Overviews. All the pages were already well cited, so it says little about a new site.

Which types suit a framework:

| Type | Fit |
| --- | --- |
| `WebSite`, `BreadcrumbList` | Yes. Google uses both. We have them. |
| `TechArticle` | Accurate. It's a schema.org subtype of `Article`, but Google's docs don't name it. Adding `dateModified` is the useful part. |
| `SoftwareSourceCode` | Accurate, but not a Google rich result. `codeRepository` is missing and would tie the site to GitHub. No evidence that it matters. |
| `SoftwareApplication` | Skip it. Google's version [needs a real rating or review](https://developers.google.com/search/docs/appearance/structured-data/software-app), and we have none. |
| `FAQPage` | No longer worth new work. Visible questions can stay for readers. |

## Freshness, sitemaps and a new domain

- **`lastmod`:** Google uses it [when it's consistently accurate](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), and ignores `priority` and `changefreq`. Bing calls it [a key freshness signal](https://blogs.bing.com/webmaster/July-2025/Keeping-Content-Discoverable-with-Sitemaps-in-AI-Powered-Search), and warns against using the build time.
- **Getting it right here takes care.** Fumadocs can [read each file's last Git commit](https://www.fumadocs.dev/docs/mdx/last-modified), but not from a shallow clone, and Vercel [clones only ten commits](https://vercel.com/docs/builds/configure-a-build). Also, `scripts/generate.ts` writes tables into `content/generated`, which Git ignores, so a page can change without its own file changing. A wrong date could be worse than none, because Google only trusts accurate ones (inference).
- **Visible dates:** Google [recommends a visible date plus `dateModified`](https://developers.google.com/search/docs/appearance/publication-dates) so it can show the right one.
- **Do dates raise citations?** Some evidence. In [252,000 controlled trials](https://arxiv.org/abs/2605.25517), a recent timestamp consistently helped a source get cited first. [Ahrefs](https://ahrefs.com/blog/do-ai-assistants-prefer-to-cite-fresh-content/) found that assistants cite pages about 26% newer than Google's results do, yet the average cited page was still 2.9 years old, and AI Overviews showed no preference. Changing a date without changing the page is [advised against by Google](https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality).
- **IndexNow** reaches [Amazon, Bing, Naver, Seznam, Yandex and Yep](https://www.indexnow.org/faq). Google isn't on the list. It speeds up discovery and doesn't promise indexing. Cloudflare's one-click version, Crawler Hints, [won't fire for our pages](https://developers.cloudflare.com/cache/advanced-configuration/crawler-hints/), because Cloudflare doesn't cache our HTML (`cf-cache-status: DYNAMIC`).
- **A new domain:** Google says [a sitemap is very helpful for a site that just launched](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl), and that crawling takes a few days to a few weeks. We found no proper study. [One developer's log](https://dev.to/ajiezai/from-0-to-69-indexed-in-14-days-a-new-domains-cold-start-log-2ih7) had 69% of English pages in Google after 14 days, but one page in Bing, with IndexNow on from day one and no links from other sites. That's a single anecdote, but it fits the idea that Bing waits for links.
- **Duplicate host:** Google treats a redirect and a canonical tag as [strong signals that add up](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls). We have the tag. [Vercel's guide](https://vercel.com/kb/guide/avoiding-duplicate-content-with-vercel-app-urls) gives the redirect to add in `vercel.json`, which leaves preview deployments alone.

## What the engines tell site owners

**Google** ([guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), [how sources are chosen](https://developers.google.com/search/docs/fundamentals/gen-ai-attribution-factuality)):

- AI Overviews and AI Mode pick from pages that its normal ranking returns, including for related searches that the model runs itself.
- A page must be indexed and allowed a snippet. The site must be included in Search's generative AI features, which is [the default](https://support.google.com/webmasters/answer/16908024).
- You can ignore `llms.txt`, "chunking", rewriting for AI, and chasing fake mentions.
- What helps is original content that isn't available elsewhere, kept accurate.
- Search Console now reports [clicks and impression share for AI answers](https://developers.google.com/search/blog/2026/12/search-generative-ai-insights).

**Bing** ([February 2026](https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview)): use clear headings, tables and FAQ sections, back claims with examples and sources, keep pages current, and use IndexNow. This is advice without data. Bing Webmaster Tools does show which pages Copilot cites and for which queries.

**OpenAI** ([help page](https://help.openai.com/en/articles/9237897-searching-the-web-with-chatgpt), [transparency page](https://openai.com/transparency-and-content-moderation/)): allow `OAI-SearchBot`, and let its IP addresses through your host and CDN. Ranking weighs intent, relevance and recency, and placement isn't guaranteed. ChatGPT sometimes uses other search providers, and the page links to Microsoft's privacy policy for them. So being in Bing may also help in ChatGPT (inference).

## Studies on what raises citations

| Study | Method and sample | Finding | Who's behind it |
| --- | --- | --- | --- |
| [GEO, KDD 2024](https://arxiv.org/abs/2311.09735) | Rewrote sources already given to the model; 10,000 queries | "Up to 40%" more visibility from quotations, statistics and references | Academic. Often misquoted: it says nothing about being found in the first place. |
| [Survey of GEO research, July 2026](https://arxiv.org/html/2607.14035v1) | Reviews the 2023 to 2026 papers | No technique has a stable effect across platforms. Relevance and position repeat best. Keyword stuffing is neutral or harmful. | One author, preprint |
| [What Gets Cited, May 2026](https://arxiv.org/abs/2605.25517) | 252,000 paired trials, 6 models, 18 factors | Relevance and position matter most, then price and recency. Formatting alone does little. | Preprint, piloted at Sprinklr, which sells customer-experience software |
| [CiteChoice, September 2026](https://arxiv.org/abs/2609.15164) | Replayed 113 matched pairs of pages from agent searches | Structured layout earned half a citation more per answer. Its effect on being cited at all was unclear. | Preprint |
| [Citation selection and absorption, April 2026](https://arxiv.org/abs/2604.25707) | 602 prompts, 21,143 citations, 3 platforms | Influential pages are longer, better structured, closer to the prompt, and hold definitions, numbers and steps | Preprint, correlation only |
| [Ahrefs brand study, May 2025](https://ahrefs.com/blog/ai-overview-brand-correlation/) | 75,000 brands, AI Overviews | Mentions on other sites correlate most (0.66), backlinks little (0.22) | Ahrefs, which sells tracking for this. Correlation only, and only sites that were already strong. |
| [Bing citations, November 2026](https://searchenginejournal.com/what-bings-ai-actually-cites-883000-citations-analyzed/595708) | 883,000 citations, 26 brands | About 2% of URLs earn half the citations | An agency's own clients, none a developer tool |
| Ahrefs on schema, Ahrefs and SE Ranking on `llms.txt`, Profound on Markdown | See above | No effect | Vendors that sell AI visibility tools. A null result goes against their interest, which makes it a little more believable. |

Read together: **be relevant to the question, state the answer plainly, and be a page the engine already finds.** The rest is small or unproven. None of these studies looked at documentation for a new developer tool.

## Only advice, with no evidence we could find

- `FAQPage`, `HowTo` or any "AI schema" to win citations.
- Splitting pages into small chunks, or writing a version for AI.
- Publishing `llms.txt` to be cited.
- Listing AI bots one by one in `robots.txt` when everything is allowed.
- Fixed page lengths, answer-first templates and keyword formulas.
- Bing's formatting tips. They're sensible for readers, but Bing shows no data.

## Still uncertain

- Whether def9.dev is verified in Search Console and Bing Webmaster Tools, and what its Cloudflare bot settings are. Both need the owner's dashboards.
- Whether any AI crawler has visited. Vercel or Cloudflare logs would show it.
- Whether other coding agents have started asking for Markdown since February.
- Which structured data types Bing uses today.
- Whether any of this carries over to a brand-new domain. Most studies used sites that were already visible.

## For the decision

Effort: **small** is a setting or a few lines. **Medium** needs code and a test. Evidence is for getting indexed or cited, unless the row says otherwise.

| Practice | Evidence | def9.dev now | Suggested action | Effort |
| --- | --- | --- | --- | --- |
| Full content in the HTML | Strong | Yes, static | Keep | None |
| Allow search and live-fetch crawlers | Strong | `robots.txt` allows all. Cloudflare looks open. | Confirm in the Cloudflare dashboard that Search, Training and Agent are all "Allow" | Small |
| Verify the site and submit the sitemap in Search Console and Bing | Strong for discovery | Unknown | Do this first. It's also the only way to measure the rest. | Small, owner only |
| One host for the site | Strong | `def9.vercel.app` serves a copy with the right canonical tag | Redirect that host to def9.dev with a 308 | Small |
| Links point at the real domain | Some | GitHub's website field uses `def9.vercel.app`. npm is fixed in `main`, not yet released. | Change the GitHub field and release | Small |
| Accurate `lastmod` | Strong for recrawling, none for citations | Missing | Add it from Git history. Needs a full clone, and a rule for pages with generated tables. Leave it out where unsure. | Medium |
| Visible date and `dateModified` | Some | Missing | Add from the same data | Small, after `lastmod` |
| IndexNow | Some, not for Google | Missing | Add a key file and submit changed URLs after each deploy. Do it after Bing is verified. | Medium |
| Clear pages that answer a real question with specifics | Some, the best repeated finding | Not reviewed here | Take to the content ticket | Large |
| Being mentioned on other sites | Some, correlation only | Nearly none, being new (inference) | Take to the outreach ticket. Never fake it. | Large |
| `.md` at the page's own URL | Some for coding agents, none for citations | 404 | Rewrite `/docs/*.md` to the existing copies. Use those URLs in `llms.txt`, the copy button and the `alternate` link. | Small |
| `Accept: text/markdown` | Some for Claude Code, Cursor and OpenCode, none for citations | Returns HTML | Optional. Try a Vercel routing rule on a preview. | Medium |
| `rel="alternate"` to Markdown | Some, one site's logs | Present | Keep | None |
| Canonical header on Markdown copies | Some, documented by Google | Missing | Add with the `.md` rewrite | Small |
| `llms.txt` | None for citations, some for coding agents | Present | Keep. Link to it from the top of each Markdown page. | Small |
| `llms-full.txt` | None for citations, weak for agents | Present, 177 KB | Keep, and spend no more on it | None |
| `WebSite` and `BreadcrumbList` markup | Strong for how results look, none for citations | Present | Keep | None |
| `codeRepository` on `SoftwareSourceCode` | None | Missing | Optional. It's accurate and cheap. | Small |
| `FAQPage` markup | None since May 2026 | On one page | Remove the code, or leave it. Keep the visible questions. | Small |
| `SoftwareApplication` markup | None without real ratings | Absent | Don't add | None |
| Chunking, AI rewrites, keyword stuffing | None, or harmful | Absent | Don't start | None |

A sensible order (inference): verify the site, fix the duplicate host and the GitHub link, add `.md` URLs, then `lastmod` with dates, then IndexNow. Leave `Accept` for last.

## How this was checked

Google's docs, Vercel's routing docs, Fumadocs' docs and both Prerender papers were read as full text. Most other pages were read through a tool that answers questions about a page, so check their exact wording before quoting them. For the other studies we read abstracts or the authors' own write-ups, not the full papers.
