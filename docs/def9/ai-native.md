# AI-native

For the preview, coding agents can use `def9 describe` for JSON operation metadata and `def9 check` for compilation and configuration validation. See [command limits](distribution.md). New apps have an `AGENTS.md` that points to the docs inside `@def9/core`. See [Docs inside the core](distribution.md#docs-inside-the-core).

## Proposed runtime integration after the preview

- **MCP adapter:** turns each operation into an MCP tool, converting its Zod schemas with Zod's built-in `z.toJSONSchema()`. Installing a module adds its tools.
- **Per-operation control:** `agent: { expose: true }` opts an operation in. Queries are safe by default. Mutations need explicit opt-in, and destructive ones add `confirm: true` for human approval.
- **Same auth for agents:** agents use scoped tokens, written as operation names (`feedback.getTop`) or module wildcards (`feedback.read`). Handlers see the usual `authUser` plus `actor.kind === 'agent'` for audit logs.
- **No escalation:** agents can never become the system actor.
- **In-app assistants:** `defineAgent(module, { tools })` reuses contract operations with the same validation and auth. An `assistant` module can be one of the installable building blocks.

## While developing

- **One predictable pattern** (`define*(module, {...})`, verb names, the contract as the source of truth) gives coding agents little room to go wrong.
- **Docs for agents:** the core ships the site's pages. The target is also for each module to ship an `AGENTS.md`, and the CLI generates an `llms.txt` describing modules, operations, models, links, extension points and slots.
- **Commands agents can drive:** `add`, `describe` (prints module and operation metadata as JSON), `check` (validates without running) and `migrate new` with non-interactive flags such as `--rename`.
- **Structured errors**, such as "operation `getTop` has no handler" or `EXTENSION_FAILED` naming the link. At runtime, tool errors carry the same `code`, `message` and `details` as HTTP errors.
- **Self-correction:** `tsc` plus `def9 check` after every edit tells an agent exactly what broke.
