---
"@def9/core": minor
"@def9/http": minor
---

`app.api(module).asPublic()` calls operations as nobody and offers only the ones with `auth: "public"`, so the result is safe to share or cache for everyone.

`app.api()` and `ctx.api()` now find a module by its ID. Code that a bundler gave its own copy of a module reaches the installed one. Before, that failed with "The app has two copies of module". A config with two copies of a module is still refused.

For framework adapters, `createFetchHost()` in `@def9/http` serves an app from web requests, with the same protections as the Fastify adapter. An adapter that restarts the app during development can set `developToken`, which keeps the first admin's setup token the same.
