# What gets docs crawled and cited in late 2026

Type: research
Status: resolved

## Question

Which technical and content practices have evidence that they get documentation indexed by search engines and cited in AI answers in late 2026? Which are only advice?

Cover crawler user agents and what each controls, `llms.txt`, Markdown copies and content negotiation, structured data including FAQ and software types, IndexNow, sitemap dates, page freshness, and how a new domain gets indexed. Compare each finding with what def9.dev already does.

## Answer

Being cited starts with being indexed. No study found shows that a file, tag or markup raises AI citations on its own. def9.dev already serves full HTML, allows every crawler and sets canonical addresses.

What is left, in the suggested order:

1. Verify the site with Google and Bing.
2. Redirect def9.vercel.app to def9.dev, and change the GitHub homepage link.
3. Serve Markdown at `/docs/install.md`, for coding agents.
4. Add accurate `lastmod` dates. Vercel's shallow clone and the generated tables make this easy to get wrong.
5. Add IndexNow, for Bing.

`llms.txt` and Markdown copies help coding agents, not citations. Google ended FAQ rich results on 7 May 2026. The research couldn't confirm Cloudflare's bot settings or see any crawler logs.

Full findings and decision table: [What gets docs crawled and cited in late 2026](https://github.com/bosquejun/def9/blob/research/crawl-and-citation/.scratch/discoverability/research/02-crawl-and-citation.md).
