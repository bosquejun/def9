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
