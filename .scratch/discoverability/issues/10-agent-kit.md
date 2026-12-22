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
