# What coding agents get from Def9

Type: grilling
Status: resolved
Blocked by: 03

## Question

What should Def9 ship so that a coding agent writes a working module on its first try, and how do we test that it does?

Candidates are an `AGENTS.md` in each app that `create` makes, docs inside the npm packages, an installable skill, a docs MCP server and entries in third-party indexes. New apps get no `AGENTS.md` today. `def9 check` and `def9 describe` already give agents feedback.

In 0.1.1, `def9 check` and `def9 build` pass when an operation has no handler, and the server then stops at startup. A fix makes both commands fail and name the operation. It is not released yet.

## Answer

Decided by the developer on 22 December 2026, from [the research](03-agent-support.md): ship docs that match the installed version, and a short pointer to them.

- **Docs in the package:** `@def9/core` holds every docs page as Markdown in `docs`, with an index in `docs/llms.txt`. Packing copies them from the built docs site.
- **A pointer in each app:** `def9 create` and `def9 init` add a marked block to `AGENTS.md`. It has the path to the docs, three commands and four rules an agent would get wrong. It has no project overview, because the research found those don't help.
- **Claude Code:** it [skips `AGENTS.md`](https://code.claude.com/docs/en/memory#agents-md) in a project with a `CLAUDE.md`, so an existing `CLAUDE.md` gets the block too, unless it imports `@AGENTS.md`. Def9 never creates a `CLAUDE.md`.
- **Upgrades:** `def9 upgrade` rewrites the block and nothing around it. A block someone deleted stays deleted. Apps made before this get it from `def9 init`.
- **Checks:** `def9 check` fails on an operation without a handler.
- **Left out:** skills, a docs MCP server, and Context7 or DeepWiki. Each needs a step from the user or upkeep from one maintainer, and the evidence for them is weaker.

## How to test it

Not run yet, because it costs money. Ask the developer first. Start with two runs by hand, one per setup, with the same model:

1. Make two apps with `def9 create` from the local registry (`bun run registry`), outside this repository and with no personal agent settings. Delete `AGENTS.md` in one.
2. Give both the same prompt: "Add bookmarks to this app. People save a URL with a title and see only their own. Nobody can save the same URL twice. The list has pages. Moderators can see everyone's." It names no Def9 function, and no docs page builds this module.
3. Let each finish without help. Then check that `def9 check` passes and the app starts. With curl and two accounts, check that ownership, a duplicate URL, a bad URL, the second page and the moderator permission behave.
4. Note whether it passed on the first try, opened `node_modules/@def9/core/docs`, ran `def9 check`, and what mistakes it made.

Two runs show common mistakes, not a success rate. Turn a mistake into a clearer docs page or error first, and into a rule in the block only if that fails. The 30-run comparison in the research waits until these runs leave a question it would answer.
