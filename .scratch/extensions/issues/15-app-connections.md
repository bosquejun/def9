# Whether the app still connects modules itself

Type: grilling
Status: open
Blocked by: 05, 06, 07

## Question

Today an app connects modules in its config with `bind()` and `on()`, and [links](../../../docs/def9/composition.md#links) are planned for the same job. [An extension in `src/modules/`](04-declaration.md) can now connect them too. Do all three stay, become part of extensions, or go away?

- [The sample's config](../../../apps/sample/src/def9.config.ts) joins billing and organizations with one `bind()` and one `on()`. Would one extension do that better, and would Def9 publish it?
- If two ways stay, when does an app use which? The philosophy asks for [one pattern everywhere](../../../docs/def9/philosophy.md#9-predictable-for-people-and-agents).
- Only the app can fill [a gap](05-open-places.md), which is the new name for what `extension()` declares. If [06](06-operations.md) lets an extension fill one too, which wins when both do?
- What changes for an app that uses `bind()` and `on()` today?
