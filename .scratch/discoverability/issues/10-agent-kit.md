# What coding agents get from Def9

Type: grilling
Status: resolved
Blocked by: 03

## Question

What should Def9 ship so that a coding agent writes a working module on its first try, and how do we test that it does?

Candidates are an `AGENTS.md` in each app that `create` makes, docs inside the npm packages, an installable skill, a docs MCP server and entries in third-party indexes. New apps get no `AGENTS.md` today. `def9 check` and `def9 describe` already give agents feedback.

In 0.1.1, `def9 check` and `def9 build` pass when an operation has no handler, and the server then stops at startup. Since 0.1.2, both commands fail and name the operation.

## Answer

Decided by the developer on 22 December 2026.

**Build**

1. **`AGENTS.md` in each app.** `create` and `init` write a short one: where the docs are, which commands check the work, and the few rules an agent gets wrong. It doesn't describe the project. If the project already has an `AGENTS.md`, Def9 adds only its own marked section. If it has a `CLAUDE.md`, Def9 prints the line to add, because Claude Code then ignores `AGENTS.md`.
2. **Docs inside `@def9/core`.** The package includes the Markdown docs, about 195 KB for 74 pages, so they match the installed version and need no web search.
3. **Refresh on upgrade.** `def9 upgrade` updates Def9's section and leaves the file alone when the developer has removed that section.

Build these after the new `.md` addresses from [the site changes](08-site-changes.md) are merged, because both change how the Markdown copies are made.

**Test**

- An agent gets the same prompt in two setups, five runs each: an app as it is today, and an app with the new files.
- It builds a bookmarks module, which the docs don't contain. People see only their own bookmarks. Hidden checks call the running app.
- The goal is at least four passes out of five on the first try with the new files, before the February launch window.
- Runs use the developer's Claude plan and count toward its limits.

**List:** the developer adds Def9 to Context7 once the first two have shipped, with a settings file Claude prepares. Def9 had no page there on 22 December 2026.

**Skip until the test shows a need:** an installable skill or plugin, a docs MCP server, and DeepWiki.

## First trial

The developer asked for one run per setup on 22 December 2026, before the five-run test. Both agents used Claude Sonnet 5.5 in Claude Code 2.1.332, sandboxed, without personal settings. Both apps came from the branch that builds this, so both had the docs inside `@def9/core`. One had its `AGENTS.md` deleted.

The prompt: "Add bookmarks to this app. People save a URL with a title and see only their own. Nobody can save the same URL twice. The list has pages. Moderators can see everyone's."

|                                  | With `AGENTS.md`            | Without it                                               |
| -------------------------------- | --------------------------- | -------------------------------------------------------- |
| Passed all 14 checks, first try  | Yes                         | Yes                                                      |
| How it found the docs            | Opened `llms.txt` first     | Listed `node_modules/@def9`, then read the core's README |
| Ran `def9 check` before stopping | Yes                         | Yes                                                      |
| Called the running app           | Didn't try, and said so     | Tried, but the sandbox blocked it, and said so           |
| Turns, time and list price       | 19 turns, 43 seconds, $0.24 | 23 turns, 79 seconds, $0.31                              |

The checks called each app over HTTP: saving, a repeated URL, bad input, signed-out callers, ownership, pages, and a moderator before and after getting the permission. A copy with its ownership rule removed failed five of them, so the checks can fail.

What to take from it:

- **It doesn't show that `AGENTS.md` helps.** Two runs can't, and the agent without it found the docs by itself.
- **The five-run test needs apps from the published 0.1.2 as its "today" setup.** An app from this branch without `AGENTS.md` still has the docs and a README that names them.
- **One error message did its job.** An agent used a Zod type that has no column, and `def9 migrate new` said what to use instead. It fixed that itself.
- **"Nobody can save the same URL twice" is unclear.** Both agents read it as once per person and said so. Reword it, or accept both.

## Five runs before the new files

On 22 December 2026, five agents built the bookmarks module on apps made with the published 0.1.2, which has neither `AGENTS.md` nor docs inside `@def9/core`. **All five passed all 10 checks on the first try.** They used Claude Sonnet 5.6 in Claude Code. [The baseline](../../../scripts/agent-test/baseline.md) has the numbers and the common mistakes.

- That already beats the goal of four out of five. So a second round with the same model can't show whether the new files help, unless it compares the work and not only the passes.
- Four of the five never opened def9.dev. They learned Def9 from its compiled code, which is what the docs inside `@def9/core` should replace.
- Still open: whether to run a second round at all, and with which model.
