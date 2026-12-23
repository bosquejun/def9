# What an extension may do around another module's operation

Type: grilling
Status: open
Blocked by: 01, 05

## Question

Which of these may a step from an extension do: watch an operation, refuse it, change its input, or change its output?

- **When it runs:** before or after the permission check and input validation, inside the transaction or after the commit, and for calls between modules as well as requests.
- **Refusing:** an operation can only answer with errors it declares, so plan limits has no error to send today, and the typed client and API reference wouldn't know about one. Vendure uses one shared error that carries the reason.
- **Limits when two people act at once:** a step that runs before the operation could let both take the last place. A count holds inside the module's own transaction, but code in there can't ask billing for the plan. Should the module ask for its limit first, then count and refuse itself?
- **Limits and invites:** refusing `createInvite` doesn't hold a member limit. Nine members with five open invites can become fourteen. People join in `acceptInvite`, which runs without an organization, because only the invite's token names it.
- **Setting itself off:** [a step on every operation](04-declaration.md) also covers the extension's own operations and the ones it calls. If the step calls an operation, what stops it from starting over?
- **What it sees:** the audit log must not store a password or token from an operation's input. Does each operation name the fields worth keeping, as in Medusa? Which actor and organization does the step run as?
- **When it goes wrong:** what a failing or slow step does to the operation, how several steps are ordered, and what happens when a request is repeated with the same `Idempotency-Key`.
- **Events:** can an extension listen to a module's events itself, and does auth have to announce its own, such as a removed user?

## What the code does today

Written on 24 December 2026, when the user asked to build [the declaration](04-declaration.md) before the spec. Its example needs `before`, so these had to be something. All of them can still change, until a release has them. [The rules](../../../docs/def9/composition.md#extensions) have the detail.

- **Only `before` and refusing:** nothing watches an operation or changes its input or output.
- **When it runs:** after the access, tenant, permission and input checks, outside any transaction, also for calls between modules.
- **Refusing:** one shared error, `EXTENSION_REFUSED` with status 403. The typed client knows it on every operation, and the API reference lists it where an extension can refuse.
- **Two people at once:** both can pass. The docs say so.
- **Limits and invites:** [the example](../../../apps/docs/content/docs/%28guide%29/extensions.mdx) counts open invites too, so nine members with one open invite are full. A plan that gets smaller afterwards doesn't stop those invites.
- **Setting itself off:** an addition is skipped for the calls it makes itself, also through other modules.
- **What it sees:** the whole input, as the caller and in their organization. Nothing marks a field as secret yet.
- **When it goes wrong:** the operation doesn't run. There's no time limit on a slow step.
- **The same `Idempotency-Key`:** a refusal leaves it unused, and a stored answer is given again without asking the extension.
