# What coding agents get from Def9

Type: grilling
Status: open
Blocked by: 03

## Question

What should Def9 ship so that a coding agent writes a working module on its first try, and how do we test that it does?

Candidates are an `AGENTS.md` in each app that `create` makes, docs inside the npm packages, an installable skill, a docs MCP server and entries in third-party indexes. New apps get no `AGENTS.md` today. `def9 check` and `def9 describe` already give agents feedback.

In 0.1.1, `def9 check` and `def9 build` pass when an operation has no handler, and the server then stops at startup. A fix makes both commands fail and name the operation. It is not released yet.
