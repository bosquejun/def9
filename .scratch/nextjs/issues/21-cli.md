# What the CLI does in a Next.js project

Type: grilling
Status: resolved
Blocked by: 07, 08, 18

## Question

`npx @def9/cli init` inside a Next.js project is the only way in. What does it add, and which commands still make sense next to `next dev` and `next build`?

- **Noticing Next.js:** what does it ask, and what does it refuse, such as an older version, the Pages Router or Cache Components turned off?
- **The module format:** `init` [stops without `"type": "module"`](../../../apps/cli/src/commands/init.ts) in `package.json`. Does a new Next.js project have it, and can `init` safely add it?
- **What it writes:** the files that [What someone writes to put Def9 in a Next.js app](07-setup.md) decides, never overwriting one. An existing `next.config.ts` needs a change inside it.
- **`def9 develop` and `def9 build`:** do they go, call Next.js, or do only what Next.js can't?
- **`def9 check`, `describe` and `migrate`** read [the compiled config in `dist/`](../../../apps/cli/src/commands/migrate.ts), which `next build` doesn't write. Can they read the TypeScript config directly?
- **TypeScript:** Def9's imports end in `.ts`, which the type check in `next build` rejects without `allowImportingTsExtensions`. Next.js projects have `@/` paths and a `tsconfig.json` of their own.
- **`def9 add` and `def9 upgrade`,** and the block that `init` writes into `AGENTS.md`, which a new Next.js project already has.

## Answer

`init` notices Next.js and adds the agreed files. Next.js's own commands stay the main ones. Decided with the developer on 28 December 2026.

- **`init`** shows every change first and never overwrites a file. Besides [the four files](07-setup.md#answer), it sets `"type": "module"` in `package.json` and `allowImportingTsExtensions` in `tsconfig.json`. A new project made with `create-next-app` 16.5.3 has neither. When it can't safely change `next.config.ts`, it prints the lines to add.
- **It refuses** a version of Next.js that's too old, the Pages Router, and Cache Components turned off, and says why. A new project has Cache Components on.
- **`next dev` and `next build`** do everything, through `withDef9()`. `init` and the docs use them.
- **`def9 develop` and `def9 build`** run Next.js's command for an app whose config names `nextjs()`, and add nothing. The developer asked for this instead of commands that stop.
- **Migrations** stay visible in the app's build script, `def9 migrate && next build`, because they change the database.
- **`migrate`, `check`, `describe`, `add` and `upgrade`** read the TypeScript config directly. So the config and the modules import each other by relative paths that end in `.ts`. Pages may use `@/`.
- **`AGENTS.md`** gets Def9's block next to the ones that Next.js writes.

The new project was only looked at. Nothing of `init` was run in it.
