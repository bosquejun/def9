# How comparable frameworks equip coding agents

Researched 22 December 2026 from project docs, source and first-party evals. Points marked **Inference** are my reading, not a source's claim.

## Answer

Next.js and Convex have settled on the same pair: **docs shipped inside the npm package, and a short block in `AGENTS.md` that says where they are**. It has the best published evidence, needs no hosting, and stays correct after an upgrade because the block only holds a path. Def9 has neither half. It already generates the Markdown.

Skills, MCP servers and third-party indexes add to this, but each needs a step from the user, and agents often don't use them even when they're there. The evidence for a better check command is thin but promising, and Def9's `check` has a gap that matters for agents: it doesn't notice a missing handler.

Almost all the evidence comes from vendors testing their own product. None of it is about a framework as new as Def9.

## The evidence

| Who ran it                                                                                         | What they compared                                                                                                      | Result                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Vercel, Jan 2026](https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals)        | Next.js 16 APIs that models hadn't learned                                                                              | No docs 53%. Docs as a skill 53%, or 79% when told to use it. Docs index in `AGENTS.md` 100%. The skill was never opened in 56% of cases.                                  |
| [Vercel, rerun Dec 2026](https://nextjs.org/evals/agents-md)                                       | With and without the `AGENTS.md` pointer. Both arms can read the bundled docs. A task passes if any of four tries does. | The strongest models score 100% either way. Most others gain: Claude Sonnet 5 went from 82% to 100%, GPT 6 Luna from 86% to 96%.                                           |
| [Convex, Dec 2026](https://github.com/get-convex/convex-evals/pull/411)                            | 124 tasks: no help, web tools, or the `AGENTS.md` block plus docs from the package                                      | Solar Mini 4.5 passed 26, 62, 91. Muse Ember 70, 87, 101. Haiku 5.5 98, 102, 102. GPT-6.3 Astra 113, 114, and 117 of the 119 it finished. The docs column is a single run. |
| [Supabase, Jul 2026](https://supabase.com/blog/introducing-supabase-evals)                         | Build tasks with and without its skills                                                                                 | Two models scored 100% with no skill. Sonnet 5 went from 78% to 100%, GPT-5.4 mini from 78% to 89%.                                                                        |
| [docs-ab-bench, Nov 2026](https://github.com/thegdsks/docs-ab-bench), paid for by Context7's maker | Context7 on or off, five runs a cell                                                                                    | On Vitest 5 in one pass: 0 of 5 without, 5 of 5 when told to use it, 2 of 5 when not told. No gain where the model knew the library.                                       |
| [arXiv 2602.11988](https://arxiv.org/abs/2602.11988), academic                                     | Repository context files on real issues                                                                                 | No general gain in success, and over 20% more cost. Useful for non-standard practices, not for overviews.                                                                  |
| [arXiv 2607.27250](https://arxiv.org/abs/2607.27250), academic                                     | Context files on 17 tasks, 288 runs                                                                                     | No measurable change in correctness.                                                                                                                                       |
| [arXiv 2601.20404](https://arxiv.org/abs/2601.20404), academic                                     | `AGENTS.md` on 124 pull requests                                                                                        | Median runtime 29% lower, output tokens 17% lower, similar completion.                                                                                                     |

Three things to take from it:

- **The academic and vendor results probably don't conflict (Inference).** The papers test files that describe a repository to an agent that can already read it. Vercel and Convex test a pointer to API docs the model lacks. **Inference:** Def9 is in the second group, more so than either vendor, since models have probably seen almost nothing about it. So keep `AGENTS.md` to a pointer, commands and rules an agent would get wrong, with no project overview.
- **Agents rarely go looking.** With web tools available, Convex saw a web tool used in [about a quarter of attempts, and a page opened in one in seven](https://github.com/get-convex/convex-evals/pull/411). Claude Code checked Supabase's docs in [under 40% of scenarios](https://supabase.com/blog/introducing-supabase-evals), even with skills loaded.
- **Small tasks stop being informative.** Next.js moved to full-app tasks scored on the first try, where the same class of models lands [between 0% and 42%](https://nextjs.org/evals). Those starter apps all include the pointer, so that suite doesn't measure it.

## Each approach

### Agent files written into new projects

**Who does it**

- **Next.js** writes `AGENTS.md` in `create-next-app`. Since 16.5, `next dev` [refreshes its own marked block on every start](https://nextjs.org/docs/app/api-reference/config/next-config-js/agentRules) and leaves the rest of the file alone. `agentRules: false` turns it off and removes the block.
- **Convex** keeps marked sections in `AGENTS.md` and `CLAUDE.md`, with [`npx convex ai-files`](https://docs.convex.dev/cli/reference/ai-files) to install, update, check or remove them. Its source says the block [stays the same across releases](https://unpkg.com/convex@1.52.0/src/cli/codegen_templates/agentDocsPointer.ts) while the docs it points at follow the installed version.
- **NestJS** puts an [`AGENTS.md` and its skills](https://docs.nestjs.com/first-steps#coding-agents) in every `nest new` project. Skills are refreshed by a command. I found no refresh for `AGENTS.md`.
- **Encore** writes [one rules file per tool](https://encore.dev/docs/ts/ai-integration) and keeps an existing file unless forced, so updates are manual.

**How an agent finds it:** by itself. [Codex](https://developers.openai.com/codex/guides/agents-md) reads `AGENTS.md` before any work, up to 32 KiB by default. [Copilot](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) reads it too. [Claude Code](https://code.claude.com/docs/en/memory#agents-md) reads it from v2.1.277, but only when the project has no `CLAUDE.md`. Otherwise `CLAUDE.md` must import it.

**Upkeep:** close to none for a pointer. Copied rules go stale in every app already created.

### Docs inside the npm package

**Who does it:** Next.js puts Markdown at [`node_modules/next/dist/docs/`](https://nextjs.org/docs/app/guides/ai-agents), and Convex at [`node_modules/convex/docs/`](https://docs.convex.dev/ai/overview) (275 files, 1.9 MB in [1.52.0](https://unpkg.com/convex@1.52.0/docs/?meta)). Convex had shipped a separate guidelines file and [dropped it](https://github.com/get-convex/convex-evals/pull/408) once the docs were in the package.

**How an agent finds it:** through `AGENTS.md`. **Inference:** without that pointer most won't, because many search tools skip `node_modules`.

**Details worth copying,** all from [Next.js](https://nextjs.org/blog/how-nextjs-makes-your-apps-safer-faster-and-better-with-every-release):

- Turning MDX into clean Markdown cut doc tokens by 14 to 19%.
- Agents stayed in `node_modules` instead of opening error links, so it bundled about 300 error pages. Nearly half of trials then read them.

**Upkeep:** a build step and a check that the packed file has the docs.

### Skills and plugins

**Format:** a folder with a `SKILL.md`, defined by [agentskills.io](https://agentskills.io/specification). An agent sees the description and opens the rest when it judges it relevant.

**Distribution**

- **From a GitHub repository,** with `npx skills add owner/repo`: [Supabase](https://supabase.com/docs/guides/getting-started/ai-skills), [Better Auth](https://www.better-auth.com/docs/ai-resources/skills), [shadcn](https://ui.shadcn.com/docs/skills), [Encore](https://encore.dev/docs/ts/ai-integration). It appears on skills.sh [once people install it](https://www.skills.sh/docs/faq). There's no form to submit.
- **Inside the npm package,** so it matches the installed version: [Prisma 8](https://www.prisma.io/docs/ai/tools/skills) with `prisma skills sync`, and [Drizzle](https://orm.drizzle.team/docs/drizzle-kit-skills) with `drizzle-kit skills`. [`npx skills sync`](https://github.com/vercel-labs/skills/blob/main/docs/commands.md#skills-sync) finds skills in any dependency. [TanStack Intent](https://tanstack.com/intent/latest/docs/registry) lists npm packages that carry its keyword.
- **As a plugin:** [Wasp](https://wasp.sh/docs/wasp-ai/coding-agent-plugin), [NestJS](https://github.com/nestjs/agent-skills), Encore and [Convex](https://docs.convex.dev/ai/overview#plugins). A Claude Code marketplace is a JSON file in a repository. A CLI can also [prompt people to install its plugin](https://code.claude.com/docs/en/plugin-hints), but only from Anthropic's official marketplace, which [takes no submissions through its portal](https://code.claude.com/docs/en/plugins/publish#submit-to-anthropics-directory).

**How an agent finds it:** only after someone installs it, then only if the description triggers. One Supabase skill loaded in [about one session in ten](https://supabase.com/blog/introducing-supabase-evals), and 60% after its description was rewritten.

**Upkeep:** medium. It's a second text that can disagree with the docs. Next.js now keeps [knowledge in the docs and uses skills for multi-step workflows](https://nextjs.org/docs/app/guides/ai-agents) such as migrations.

### Docs MCP servers

**Tools:** usually list, search and read. [Fumadocs](https://www.fumadocs.dev/docs/headless/utils/mcp), which Def9's site uses, offers `list_pages`, `get_page` and `search`. Supabase has [`search_docs`](https://supabase.com/docs/guides/getting-started/mcp) next to its project tools. [Better Auth](https://www.better-auth.com/docs/ai-resources/mcp) hosts one and adds it to an editor with `npx auth mcp`.

**Can a static site offer one? Not from its exported files.** A remote server must [answer HTTP POST](https://modelcontextprotocol.io/specification/latest/basic/transports), and a Next.js static export only [renders `GET` handlers at build time](https://nextjs.org/docs/app/guides/static-exports#route-handlers). The alternatives are:

- a small separate function that serves the exported Markdown
- a local server shipped on npm that reads bundled docs, which adds little over reading the files (**Inference**)
- a free hosted one: [GitMCP](https://github.com/idosal/git-mcp) works for any public repository with no setup, and [DeepWiki](https://docs.devin.ai/work-with-devin/deepwiki-mcp) and Context7 have their own

**How an agent finds it:** it doesn't. Someone adds it to each client.

**Evidence:** I found no test of a docs MCP server against bundled docs.

### Context7 and DeepWiki

|           | Context7                                                                                                                                                                    | DeepWiki                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Listing   | [Anyone can add a public repository](https://context7.com/docs/adding-libraries), not only its owner                                                                        | [Anyone can submit a public repository](https://docs.devin.ai/work-with-devin/deepwiki) |
| Cost      | [Free for public libraries and owner tools](https://context7.com/docs/plans-pricing). Users get 1,000 calls a month free.                                                   | Free for public repositories, MCP included                                              |
| Control   | [`context7.json`](https://context7.com/docs/library-owners): folders, exclusions, versions, short rules. Claiming the library adds usage figures and more manual refreshes. | `.devin/wiki.json`: notes and an exact list of pages                                    |
| Content   | Your docs, in pieces                                                                                                                                                        | A wiki generated from your code, so mistakes aren't yours to edit directly              |
| Freshness | [45 days for less popular libraries](https://context7.com/docs/library-updates), and only if requested. A GitHub Action can refresh on push.                                | No schedule found                                                                       |

**How an agent finds it:** the user has to have the tool installed. **Inference:** for Def9 this is mostly a way to be present where people already look, and the main risk is someone else listing it badly first.

### Commands and errors for agents

- **JSON output:** shadcn's skill runs [`shadcn info --json`](https://ui.shadcn.com/docs/skills) to read the project's setup before writing code. I found no test of this on its own.
- **No prompts:** `nest new` [asks nothing without a terminal](https://docs.nestjs.com/cli/usages#nest-new) and prints the defaults it chose. Convex has an [agent mode](https://docs.convex.dev/cli/agent-mode) that needs no login.
- **Errors that name the fix:** Next.js prints [labelled options and a link](https://nextjs.org/docs/app/guides/ai-agents) to a page written for agents.
- **Check commands:** Next.js is [trying a per-route check](https://nextjs.org/blog/how-nextjs-makes-your-apps-safer-faster-and-better-with-every-release). On one layout task the pass rate rose from 18% to 50%. In another experiment, every agent that saw a dev warning fixed the problem. Neither has shipped.

**How an agent finds it:** from `AGENTS.md`, `package.json` scripts or the output of a command it already ran. **Upkeep:** low, since it's product code with tests.

## Def9 today

| Approach                 | State                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent files              | None. [`init/files.ts`](../../../apps/cli/src/init/files.ts) writes a config, a tsconfig and `.gitignore`. [`upgrade.ts`](../../../apps/cli/src/commands/upgrade.ts) only changes versions. |
| Docs in the package      | None. Packages publish `dist` and a README, and the core README links to `main` on GitHub, not to the installed version's docs.                                                             |
| Markdown on the site     | Done: `llms.txt`, `llms-full.txt` (177 KB) and a copy of each page, linked from the page's head.                                                                                            |
| Skills, plugin, docs MCP | None.                                                                                                                                                                                       |
| `def9 describe`          | Versioned JSON: operation names, kinds, access and descriptions. No input or output shapes, routes or models.                                                                               |
| `def9 check`             | Compiles and validates the config. Prints text and exits 1 on failure, with no JSON.                                                                                                        |
| Scaffolding              | `def9 create` takes its name as an argument and asks nothing, so an agent can already run it.                                                                                               |

**`check` misses a missing handler.** If an agent adds an operation to a contract and forgets its handler:

- TypeScript accepts it, because each handler is [optional in the type](../../../packages/def9/src/server/handlers.ts). I type-checked a module with one of two handlers left out and got no error. A wrong return shape did give one.
- `def9 check` doesn't load handlers. [`inspect.ts`](../../../apps/cli/src/commands/inspect.ts) shows this and [the distribution docs](../../../docs/def9/distribution.md) say so. I read this rather than ran it.
- The app then fails at startup with `Missing handler for waitlist.list`, from [`runner.ts`](../../../packages/def9/src/server/runner.ts).

So the [waitlist tutorial](<../../../apps/docs/content/docs/(guide)/waitlist.mdx>) is wrong where it says TypeScript catches a forgotten operation, and [ai-native.md](../../../docs/def9/ai-native.md) promises more than `check` does. An agent that runs only `tsc` and `check` would report success on a broken app.

## Testing whether an agent can write a module

**Inference throughout.** Def9 already has most of the parts: `scripts/check-preview-packages.mjs` builds an app from packed packages offline, and `scripts/check-waitlist.mjs` drives a module through the typed client.

1. **Task.** Ask for a module the docs don't contain, since the waitlist can be copied. For example, bookmarks: people see only their own, a URL is unique per person, the list is paginated, and one operation needs a permission. Write the prompt as a developer would, without naming Def9's functions.
2. **Grade by behaviour, with checks the agent can't see.** `def9 check` passes, the app starts, and HTTP calls prove ownership, validation, pagination and the permission. First confirm the grader passes a correct module and fails a broken one.
3. **Compare three setups:** an app as created today, the same with an `AGENTS.md` pointing at `llms.txt`, and the same with an `AGENTS.md` pointing at docs in `node_modules`.
4. **Record** first-try pass or fail, whether it opened the docs, whether it ran `check`, and what it cost.
5. **Start tiny.** One run per setup by hand shows the common mistakes. Then do five runs each on one strong and one cheaper model, 30 in all. Only a large difference means anything at that size.

A shell script around `claude -p` or `codex exec` is enough. Use a clean container so personal settings and skills don't leak in, and don't use Claude Code's `--bare`, which [skips files such as `CLAUDE.md`](https://code.claude.com/docs/en/headless#start-faster-with-bare-mode). Or use Vercel's MIT-licensed [`@vercel/agent-eval`](https://github.com/vercel-labs/agent-eval), which hides the grader, records files read and commands run, and uses Docker when there's no Vercel token.

For cost, Next.js's much larger tasks average [$0.65 a run on Sonnet 5.5 and $2.77 on Opus 5.5](https://nextjs.org/evals). At those rates, 30 runs split between the two come to about $50. Run it before a release, not on every commit.

## Comparison

"Fit" is **Inference**, for a project with one maintainer.

| Approach                            | Who does it                                                 | Evidence it helps                                                                         | Upkeep                                          | Fit                                               |
| ----------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| `AGENTS.md` pointer to bundled docs | Next.js, Convex. NestJS points at its site.                 | **Strong** for APIs a model doesn't know and for cheaper models. Vendor-run, two vendors. | Low: a build step and a marked block            | Best. Reuses the Markdown the site already makes. |
| `AGENTS.md` with written rules      | Encore, and Wasp through its plugin                         | **Some**, mixed. Rules are followed, overviews don't help.                                | Medium: old apps keep old rules                 | Good for a few lines, such as commands to run     |
| `llms.txt` and Markdown pages       | Most of them, and Def9                                      | **None** found on its own. Agents seldom fetch docs unprompted.                           | None left to do                                 | Keep                                              |
| Check command that catches more     | Next.js, as an experiment                                   | **Some**: one task, 18% to 50%                                                            | Low                                             | Best. Also helps people.                          |
| JSON output                         | shadcn, Def9                                                | **None** found on its own                                                                 | Low                                             | Good. Extend when a test shows a need.            |
| Skill inside the package            | Prisma, Drizzle, TanStack Intent                            | **Some**: skills help cheaper models but often don't load                                 | Medium                                          | Later, for a workflow such as upgrading           |
| Skills repository or plugin         | Supabase, Better Auth, shadcn, NestJS, Wasp, Encore, Convex | **Some**, as above                                                                        | Medium to high: versions drift from the package | Weak for now                                      |
| Own docs MCP server                 | Better Auth, Supabase, Fumadocs sites                       | **None** found                                                                            | Medium: hosting outside the static export       | Weak for now                                      |
| Context7                            | Anyone can list a project                                   | **Some**: small, sponsored, mostly when told to use it                                    | Low: one JSON file                              | Good. Cheap to claim.                             |
| DeepWiki                            | Anyone can list a project                                   | **None** found                                                                            | Low                                             | Optional                                          |

**Inference, suggested order for the decision:** make `check` load handlers, run the small test on today's app, ship docs in `@def9/core` with an `AGENTS.md` pointer written by `create` and `init`, then run the test again. `def9 develop` or `def9 upgrade` could refresh the block.

## What stays uncertain

- **Transfer.** Every eval covers a framework models already partly know. Def9 could gain more from docs, or fail for other reasons.
- **Independence.** Vercel, Convex and Supabase each test their own product. Convex's docs run is one pass per model and a day old.
- **Combined effect.** Convex tested the block and the docs together, against neither, so it doesn't separate them. Vercel's rerun isolates the pointer.
- **Build order.** The docs site builds from the packages, so putting its output into a package needs a step at release time. I didn't design one.
- **Current listings.** I didn't look up whether Def9 is already on Context7 or DeepWiki.
- **Opting out.** I found no documented way to remove a public repository from either index.
