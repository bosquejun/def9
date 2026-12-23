---
"@def9/admin-kit": patch
---

Build more of a module's admin screens from the kit. `useModuleSearch()` keeps a filter in the page's address, so it survives going back, and `ModuleLink` takes a `search` to link straight to a filtered list. `useWebhookUrl()` gives the address to enter at a provider that calls your app. `ConfirmDialog` takes a `dismissLabel` for questions that "Cancel" doesn't answer.
