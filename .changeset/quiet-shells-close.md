---
"@def9/cli": patch
---

On Windows, `def9` commands no longer print Node's `DEP0190` warning when they run npm, and `def9 develop` lets your app close properly before it restarts or stops.

Stopping `npm run dev` with Ctrl+C now always counts as a normal stop. On a busy computer it could end as if something had killed it, although your app had closed properly.
