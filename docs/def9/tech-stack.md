# Tech stack

## Libraries

| Area               | Choice                                  | Notes                                                                                                                           |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Schemas            | Zod `^4.5`                              | Zod only. `resource()` needs `.omit()` and `.partial()`, which Standard Schema can't offer. JSON Schema via `z.toJSONSchema()`. |
| Database           | Kysely `^0.29`                          | Peer dependency, since Kysely is pre-1.0 and minors can break. See [data-layer.md](data-layer.md).                              |
| SQLite drivers     | `node:sqlite`, `bun:sqlite`, D1, libSQL | Chosen by the `sqlite` adapter per runtime. `bun:sqlite` only inside the adapter.                                               |
| Postgres driver    | `pg`                                    | Through Kysely's Postgres dialect.                                                                                              |
| Client data        | TanStack Query                          | `@def9/client/query` builds its options, for any UI framework. Optional peer dependency.                                        |
| Router integration | TanStack Router with Vite 8             | First integration. Next.js later.                                                                                               |
| UI                 | React first                             | The client layer is framework-neutral, so others such as Vue can follow.                                                        |

## Runtimes

- Published packages are runtime-neutral: Node, Bun and Deno.
- **Node is the main CI target.** Node 26 has been the Active LTS since 28 Oct 2026, and Node now ships one major a year, each becoming LTS.
- **Proposed minimum: Node 24**, which provides `node:sqlite` without a native build. CI runs on Node 24, Node 26 and Bun.

## Tooling

| Area                      | Choice                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Package manager           | `bun install`, workspaces for the `@def9/*` packages, isolated linker                                                     |
| Scripts and dev CLI       | `bun run`, `bunx`                                                                                                         |
| Tests                     | Package scripts type-check `tests/**/*.test.ts` before running them with Node's built-in test runner on Node 24 or later. |
| Builds                    | plain ESM plus `.d.ts` per package (proposed: tsdown)                                                                     |
| Lint                      | proposed: ESLint, which hosts the custom rules                                                                            |
| Versioning and changelogs | Changesets                                                                                                                |
| Publishing                | `npm publish` from CI, with archives packed by Bun, which rewrites `workspace:` and `catalog:` versions                   |
| Monorepo tasks            | Bun workspaces only; no Turborepo until builds get slow                                                                   |

## Rules for Bun

Bun runs installs and scripts. It never becomes something users depend on.

- **No Bun-only APIs in published code.** A lint rule forbids `Bun.*` and `bun:*` imports outside dev tooling, the Bun server adapter and the SQLite adapter's Bun driver.
- **Tests run on Node in CI**, because `bun test` can't prove Node compatibility.
- **At least one example app runs on Node locally**, not just in CI.
- **The CLI runs on Node.** The `@def9/cli` workspace provides the `def9` executable.
- **The isolated linker** makes undeclared dependencies fail locally instead of in users' installs.
- **A Bun server adapter comes almost free:** the Fetch-based core runs directly on `Bun.serve`.

## Custom lint rules

- No `Bun.*` or `bun:*` imports in published code
- Contract files import only Zod and the SDK
- Query names start with `get`, `list`, `search` or `count`
- Models contain no `.transform()`, `.refine()` or `.optional()`
