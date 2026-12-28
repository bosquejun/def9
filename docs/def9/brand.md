# Brand

Def9 is confident, playful and built for developers: it should feel like a tool, not a corporation.

## Name and tagline

**Def9 once. Ship everywhere.**

The name refers to the `define*` API at the heart of the framework and to `def`, the keyword that defines a function in Python and Ruby. It's pronounced "define". Write "Def9" in prose and `def9` in code and commands. Its packages are `@def9/*`.

The tagline is for playful spots, such as social posts and the CLI banner. Never use it as a description or in search results: it doesn't say what Def9 is, and "everywhere" suggests more hosts than the preview supports.

## Copy

| Use                                                                    | Copy                                                                                                                                                                 |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The one sentence: GitHub, npm, search results, `llms.txt`, social bios | Def9 is a TypeScript framework for SaaS apps: install auth, teams, billing and an admin as modules instead of maintaining a boilerplate.                             |
| What comes second, where there's room                                  | A module can bring its own database tables, API, permissions and admin screens, all typed from one Zod contract, and you write your own the same way.                |
| Home page title                                                        | Def9: TypeScript SaaS framework with auth, teams and admin                                                                                                           |
| Home page headline                                                     | Install features. Write what's yours.                                                                                                                                |
| Home page introduction                                                 | Def9 (pronounced "define") is a TypeScript framework for SaaS apps. Install auth, teams, billing and an admin as modules you update, not a boilerplate you maintain. |

The site reads the first three from [shared.ts](../../apps/docs/src/lib/shared.ts). READMEs open with the sentence and add (pronounced "define"). The home page introduction stays shorter, because the headline and the sections below it do the rest.

- **Framework:** not a platform, toolkit or starter kit. Def9 has no email and no pages for an app's own customers, which people expect from a starter kit.
- **Module:** the name for an installable part. Name the modules where you can, because people search for auth, billing and admin, not for modules. The title leaves billing out, because search results cut it off after about 60 characters.
- **Teams:** only when introducing Def9 to newcomers. Everywhere else, write "organizations", as [the glossary](../../GLOSSARY.md) says.
- **Boilerplate:** the thing to compare Def9 with. A boilerplate is a copy you maintain, and Def9's modules are packages you update.
- **Zod and AI agents:** never in the first sentence. Zod explains how Def9 works. Leave agents out until Def9 ships something for them.

## Logo brief

- **Audience:** indie and solo web developers, Gen Z to younger millennials.
- **Core idea:** define once, ship everywhere.
- **Cues to explore:** the 9 as the hook (a block, a hook or a crate tag); "def" in monospace; building blocks snapping together; a contract seal or stamp.
- **Wordmark:** lowercase `def9`.
- **Avoid:** shipping containers, rockets and anything corporate.
