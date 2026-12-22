---
"@def9/core": patch
---

A module's own defaults for its extension points, from `defineHandlers(module, handlers, { extensions })`, now work in an app that installs the module. Before, startup failed with "has no binding and no default" unless the app filled in every extension point itself.
