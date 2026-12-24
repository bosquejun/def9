# Philosophy

Every design decision is checked against these principles. When two conflict, the earlier one wins.

## 1. Define once, derive everything

The contract is the single source of truth. Routes, validation, typed clients, TanStack Query options, agent tools and docs are derived from it, never written by hand. The Zod model is the single source of truth for storage: tables, column types and migrations come from it.

The contract describes the module; the app configures it. Anything that's the same in every app goes in the contract. Anything an app or environment decides (config values, secrets, grants, the module `id`) stays out.

## 2. Modules stand alone

A module works without any other module installed. The exception says so in its definition: an [extension](composition.md#extensions) names the modules it adds to, and any module can name the ones it calls in `needs`. The app doesn't start without them.

No module calls another one's services, reads its tables or changes its code. When modules that don't name each other should work together, the **app** connects them with links and bindings. That's what makes building blocks take apart cleanly, and it's the line between Def9 and a starter kit.

## 3. Secure by default

Module authors can't forget security, because the core won't start without it: every operation declares `auth` and an `output` schema, input is always validated, and in-process calls run the same checks as HTTP ones. Safe is the default and unsafe is explicit (`asSystem(reason)`, agent opt-in).

## 4. Explicit over magic

No files loaded by naming convention, no implicit admin actor, no guessed renames in migrations, no silent fallbacks when a [binding](composition.md#gaps-and-bindings) fails. If something happens, it's written down in code or config where people and agents can see it.

## 5. Headless-first, UI optional

The API, typed client and agent tools are the module. Pages, nav and widgets are an extra that can be turned off per module or per app, and a headless build ships no React at all.

## 6. Portable by design

The core speaks the Web Fetch standard. One model runs on SQLite and Postgres, and one migration file runs on both. Published packages never use runtime-specific APIs, so Def9 runs on Node, Bun and Deno.

## 7. Own your code

Install a module as a package to get updates, or eject it into your project to change anything. The core can't tell the difference.

## 8. One word per concept

Docs, code, CLI output and error messages use the same term for the same thing. See [lexicon.md](lexicon.md).

## 9. Predictable for people and agents

One pattern everywhere (`define*(module, { ... })`), verb-named operations, structured errors and a CLI that describes and checks without running. A coding agent should have little room to go wrong, and a clear message when it does.

## 10. Small core, say no

Features go in the core only when a real module needs them. Everything else is a module, an adapter or later.
