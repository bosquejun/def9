# Which site changes to make for search and AI answers

Type: grilling
Status: resolved
Blocked by: 02

## Question

Which technical changes to def9.dev are worth making, given the evidence and what is already there?

Known gaps to weigh: the sitemap has no dates, `/docs/install.md` returns 404 while the Markdown copy lives under `/llms.mdx/docs/install.md`, asking for `text/markdown` returns HTML, and def9.vercel.app serves the same site. The GitHub repository's homepage link pointed there until 22 December 2026.

An SEO audit the developer ran on 22 December 2026, checked against the live home page the same day:

- **Response time, 0.43 seconds against a 0.4 limit.** Real but minor. Four requests from the developer's machine took 0.53 to 0.79 seconds to the first byte. Cloudflare passes every page through to Vercel without caching it (`cf-cache-status: DYNAMIC`).
- **Two images without alt text.** Not a problem. Both have an empty `alt`, which is right for decoration.
- **Repeated link texts.** Not a problem. "Docs" and "GitHub" each appear twice and lead to the same place both times.
- **Few sharing options.** Not worth adding for developers.

IndexNow is no longer a candidate, because the developer [skipped Bing](05-search-registration.md).

## Answer

Decided by the developer on 22 December 2026. Make three changes:

1. **One address for the site.** def9.vercel.app redirects permanently to the same page on def9.dev. Vercel's preview deployments keep working.
2. **Markdown at each page's own address.** `/docs/install.md` returns the Markdown copy of `/docs/install`, and so on for every docs page. `llms.txt`, the Copy Markdown button and the `alternate` link use the new addresses, and the old `/llms.mdx/` ones keep working. Each copy names the normal page as canonical in an HTTP `Link` header and starts with a link to `llms.txt`.
3. **Accurate dates.** Docs pages show when they were last updated, with the same date in the sitemap and in `dateModified`. Dates come from Git history. A page gets none where the date could be wrong, which today means the 23 of 74 pages with tables generated from code.

**AI training stays allowed.** It's how later models could learn to write Def9 code. The developer checks in Cloudflare's AI crawler settings that search, training and agents are all allowed.

Left alone:

- **Markdown through the `Accept` header.** A static export can't do it without special hosting rules, and few requests use it.
- **Caching pages in Cloudflare.** It could show old pages after a deploy. Return to speed if Search Console reports a problem.
- **More structured data.** The best test found no effect on AI citations.
