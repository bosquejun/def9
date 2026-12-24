---
"@def9/core": patch
"@def9/http": patch
"@def9/cli": patch
---

Write extensions: modules that add to other modules. An extension can run your code before another module's operation and refuse it, such as to hold the member limit of a plan:

```ts
const planLimits = defineModule({
  id: "plan-limits",
  contract: defineContract({ operations: {} }),
  adds: { memberLimit: before(organizations, "createInvite") },
  needs: [billing],
  server: () => import("./server/handlers.ts"),
})
```

The caller of a refused operation gets `403 EXTENSION_REFUSED` with your reason. An app installs an extension like any module, and turns one addition off with `{ ...planLimits(), adds: { memberLimit: false } }`. See [Extensions](https://def9.dev/docs/extensions).

Any module can now list the modules it calls in `needs`, and the app doesn't start without them. `def9 describe` shows `needs` and `adds` for each module, and `def9 check` names additions without code. When code calls another copy of an installed module, the error says so instead of calling the module missing.

**If you wrote your own transport**, handle the new `extension_refused` result of `invoke()`.
