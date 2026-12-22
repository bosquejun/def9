---
"@def9/core": patch
"@def9/cli": patch
---

Coding agents can now find the docs for the version of Def9 you have installed. `@def9/core` includes them as Markdown, and `def9 create` and `def9 init` add a short block to `AGENTS.md` that says where they are, which commands to run and what is easy to get wrong. Your own text in the file stays as it is. If you have a `CLAUDE.md`, `def9 init` prints the line to add to it, because Claude Code otherwise skips `AGENTS.md`.

`def9 upgrade` keeps the block up to date. To add it to an app you already have, upgrade and then run `npx def9 init`.
