# Which pages to write

Type: grilling
Status: resolved
Blocked by: 01, 02, 06

## Question

Which new pages would bring in developers who don't know Def9 yet, and in what order?

Candidates are comparisons with named alternatives, use cases, tutorials and a blog. Decide where they live, since the docs cover only what works today, and whether to name competitors. Only the "What is Def9?" page answers common questions today.

The same audit counted 417 words and 2 paragraphs on the home page and asks for 800 words. The live page has about 500 words and 19 paragraphs. No evidence was found for a word-count target, so length alone is no reason to add text. Whether the page answers what developers search for is the real question.

The home page counts here too. Its introduction and title are [already decided](06-positioning.md). Decide whether it also needs a section that compares Def9 with a boilerplate.

## Answer

Decided by the developer on 22 December 2026. Write five pages, in this order, and publish them before the February launch window:

1. **Def9 or a SaaS boilerplate?** For people searching "SaaS boilerplate" or "starter kit".
2. **Tutorial: build an API with teams and invites.** For people building a multi-tenant app on Node.
3. **Def9 and Better Auth.** For people searching "better auth admin ui".
4. **Def9 and Wasp.** For people looking for "Laravel for JavaScript".
5. **Tutorial: add an admin panel to your app.** For people searching "node js admin panel".

- **Place:** all in the docs. The tutorials join the waitlist one, and the comparisons get a new "Compare" group. Docs pages already get search titles, a sitemap entry and a Markdown copy.
- **Comparisons:** name the other project, link each claim to that project's own docs, show the date it was checked, and say when the other project is the better choice. Stop at three, because rivals change and each page needs rechecking.
- **Home page:** one short section comparing Def9 with a boilerplate: a heading, two sentences and a link to the first page.
- **Blog:** none for now. A launch article is a question for the [launch plan](12-launch-plan.md).
- **After these five:** add a page only when Search Console shows what people search for.

Two limits on what the pages may promise, checked in the code and docs:

- Def9 starts its own Fastify server, and the docs show no way to join one that already runs. Don't promise "add teams to your existing Fastify app".
- The admin only shows Def9 modules. Don't promise "an admin panel for any TypeScript API".
