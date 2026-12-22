---
"@def9/admin": patch
---

An organization's Members and Invites pages load while `npm run dev` runs. They said "This didn't load", as did any admin screen that uses the contract of another module you installed from npm. An admin you built with `npm run build` was not affected.

Every module's screens now also share one copy of `@def9/core`, even if the app has another version of it installed.
