# What Def9 should be known as

Type: grilling
Status: resolved
Blocked by: 01

## Question

Which category and which one sentence should every surface use for Def9: the site, npm, GitHub and `llms.txt`?

The surfaces disagree today. The site says "a TypeScript framework of installable features". `PRODUCT.md` says "Build your SaaS one feature at a time". The npm description in `docs/def9/brand.md` promises React hooks and AI-agent tools that don't exist. The GitHub repository has no description or topics, and the packages have no npm keywords.

## Answer

Decided by the developer on 22 December 2026.

**The sentence, used everywhere:** Def9 is a TypeScript framework for SaaS apps: install auth, teams and an admin as modules instead of maintaining a boilerplate.

**The follow-up, where there is room:** A module can bring its own database tables, API, permissions and admin screens, all typed from one Zod contract, and you write your own the same way.

**Home page title:** Def9: TypeScript SaaS framework with auth, teams and admin

**Home page introduction,** shortened after seeing the full sentence there: Def9 (pronounced "define") is a TypeScript framework for SaaS apps. Install auth, teams and an admin as modules you update, not a boilerplate you maintain.

The choices behind it:

- **Category:** a TypeScript framework, not a platform, toolkit or starter kit.
- **Pieces:** say "module" and name them. "Install features. Write what's yours." stays as the headline.
- **Teams:** allowed when introducing Def9 to newcomers. Everywhere else it is "organizations", as the [glossary](../../../GLOSSARY.md) says.
- **Contrast:** boilerplates. Theirs is a copy you maintain, and Def9's modules are packages you update.
- **SaaS:** say Def9 is for SaaS apps. Never call it a starter kit, because it has no billing, email or social sign-in.
- **Left out of the first sentence:** the Zod contract, which explains how it works, and AI agents, until something ships for them.
- **Tagline:** "Def9 once. Ship everywhere." is for playful spots only, never a description or search result.
- **npm keywords:** `typescript`, `framework`, `saas`, `nodejs`, `auth`, `multi-tenant`, `admin`, `fastify`, `sqlite` and `zod` on `@def9/core` and `@def9/cli`. Other packages use the ones that fit.

The GitHub description, homepage and topics were set the same day, and the wording was applied to the site, its social image, the READMEs, the brand and product docs, and the package files. [brand.md](../../../docs/def9/brand.md) holds the approved copy from here on.
