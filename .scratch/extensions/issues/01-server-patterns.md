# How other frameworks let one package add to another on the server

Type: research
Status: resolved

## Question

How do extensible frameworks let a package add to what another package does on the server, without editing its code? Cover Backstage, whose backend already has "extension points", and Medusa, Payload, Vendure, Strapi, Directus and Better Auth where they have public docs or source. Use WordPress for what happens over many years.

For each, record:

- what the adding package declares, how it names its target, and whether it can target everything at once
- steps around an operation: whether they only watch or can also refuse or change the input and output, how several are ordered, which errors they may return, and whether they run in the same transaction
- extra fields on another package's records: where they're stored, and how they reach types, validation, the API and its documentation
- who opens a place: the host for everything, or each package's author
- what breaks when the target changes, and what the maintainers later changed or regretted

## Answer

No framework here covers all three test cases with one mechanism. The evidence favors three narrow places, one per test case, over a general step that can change anything. WordPress argues the other way: in 2026 it added general steps around its newest operations, because plugins had built their own.

- **Audit log:** only a step that the framework itself runs sees everything. Medusa, Strapi and Directus built their audit logs in. On WordPress, the Stream plugin needs 23 hand-written connectors.
- **Plan limits:** Vendure is the closest. Several packages can refuse, the first refusal wins, and the caller gets one declared error that carries the reason.
- **How limits fail:** a path forgets to check, or two requests pass the check at the same moment. Better Auth had to fix both.
- **User profiles:** columns on the other package's table show up in the API by themselves, but the two packages then share names and migrations. A table of its own keeps them apart, but something has to show its fields and delete them.
- **One handler per place clashes.** In Medusa, a plugin and an app that both used one hook crashed at startup.

What this means for Def9, still to be decided:

- Calls between modules already run the same pipeline as requests, so one step there would see everything.
- A limit holds only if the module counts inside its own transaction. Code in there can't ask billing for the plan, because a transaction covers one module. A step that runs before it could let two people take the last place. One way out is that the module asks for the limit first, then counts and refuses itself.
- `extension()` can't carry a refusal today. A second binding is refused, and one that throws becomes a `500`.
- Auth announces nothing when a user is removed, and the planned links leave their rows behind.

Habits worth copying: name what you extend by importing it, so a renamed target fails at type-check. Keep added fields under one key. Avoid designs where the order of extensions matters.

This comes from reading docs and source, and nothing was run. I found no figures for how much steps around every operation slow an app down.

Full findings and sources: [How other frameworks let one package add to another on the server](https://github.com/bosquejun/def9/blob/research/extensions-server-patterns/.scratch/extensions/research/01-server-patterns.md).
