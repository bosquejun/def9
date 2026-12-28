# What the CLI does in a Next.js project

Type: grilling
Status: open
Blocked by: 07, 08, 18

## Question

`npx @def9/cli init` inside a Next.js project is the only way in. What does it add, and which commands still make sense next to `next dev` and `next build`?

- **Noticing Next.js:** what does it ask, and what does it refuse, such as an older version, the Pages Router or Cache Components turned off, which [an app on Edge needs](23-edge-support.md)?
- **The module format:** `init` [stops without `"type": "module"`](../../../apps/cli/src/commands/init.ts) in `package.json`. Does a new Next.js project have it, and can `init` safely add it?
- **What it writes:** the files that [What someone writes to put Def9 in a Next.js app](07-setup.md) decides, never overwriting one. An existing `next.config.ts` needs a change inside it.
- **`def9 develop` and `def9 build`:** do they go, call Next.js, or do only what Next.js can't?
- **`def9 check`, `describe` and `migrate`** read [the compiled config in `dist/`](../../../apps/cli/src/commands/migrate.ts), which `next build` doesn't write. Can they read the TypeScript config directly?
- **TypeScript:** Def9's imports end in `.ts`, which the type check in `next build` rejects without `allowImportingTsExtensions`. Next.js projects have `@/` paths and a `tsconfig.json` of their own.
- **`def9 add` and `def9 upgrade`,** and the block that `init` writes into `AGENTS.md`, which a new Next.js project already has.
