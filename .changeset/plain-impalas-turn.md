---
"@def9/core": minor
"@def9/http": minor
"@def9/billing": minor
---

What you fill with `bind()` is now called a **gap**: something a module asks your app for, such as the name billing puts on an organization's invoices. It used to be called an extension point, but [an extension](https://def9.dev/docs/extensions) is now a module that adds to others. The old names are gone, so your app may need changes.

**If you use `bind()` with billing**, pass it `billing.contract.gaps.resolveCustomer` instead of `billing.contract.extensionPoints.resolveCustomer`. `bind()` and `bindings` stay the same.

**If a module of your own uses `extension()`**, rename these:

| Before                                                    | Now                                     |
| --------------------------------------------------------- | --------------------------------------- |
| `extension()`                                             | `gap()`                                 |
| `extensionPoints` in `defineContract()`                   | `gaps`                                  |
| `extensions` in `defineHandlers()`                        | `gaps`                                  |
| `ExtensionFailedError`, which has the name in `extension` | `GapFailedError`, which has it in `gap` |
| `ExtensionPoint`                                          | `Gap`                                   |
| `ExtensionContext`                                        | `GapContext`                            |
| `ExtensionImplementation`                                 | `GapImplementation`                     |
| `ExtensionDefaults`                                       | `GapDefaults`                           |
| `CallExtension`                                           | `CallGap`                               |

**If you check for the error `EXTENSION_FAILED`**, check for `GAP_FAILED` instead. An operation fails with it when the function you bound, or the module's default, throws or returns the wrong shape. `details.gap` names it, such as `billing.resolveCustomer`. `EXTENSION_FAILED` now only means that an extension broke.

**If you wrote your own transport**, handle the new `gap_failed` result of `invoke()`. A module's runner has `hasGaps` instead of `hasExtensionPoints`.
