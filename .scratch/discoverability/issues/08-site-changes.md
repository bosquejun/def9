# Which site changes to make for search and AI answers

Type: grilling
Status: open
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
