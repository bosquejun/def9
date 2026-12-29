# Environment variables

Def9 reads a few settings from the environment so a deployment can change them without editing `def9.config.ts`. [The reference](../../apps/docs/content/docs/%28reference%29/environment.mdx) lists every variable. Its tables come from the declarations, through [the docs app's generator](../../apps/docs/scripts/generate.ts). To declare your own, see [Modules](../../apps/docs/content/docs/%28guide%29/modules.mdx).

## How declarations work

Each module, provider, and the app declare the variables they read as a Zod schema with `defineEnv()`. `defineConfig` checks every declaration together, so one run lists every invalid or missing variable. Each error names the variable and the rule it broke, never its value. At startup, `createApp` warns about any set `DEF9_` variable that nothing declares, which usually means a typo.

- **They belong to the module, never the contract.** Clients import the contract, and it feeds the public OpenAPI document. The declaration holds only names and rules, and Def9 reads the values on the server.
- **`values()`** returns the set, valid variables. Invalid ones are left out, so defaults still resolve, and the config check reports them.
- **Providers** declare theirs as an `env` field, as `fastify()` does with `fastifyEnv`.
- **Name variables** `DEF9_<AREA>_<SETTING>`, and describe each with `.describe()`, including its default. The reference shows that text.
- **`DEF9_ADMIN_DEV_URL`** is where `def9 develop` serves the [admin](admin.md#while-developing), so the app can redirect there. **`DEF9_ADMIN_DEV_TOKEN`** is the setup token for the run, so [the setup link](auth.md#the-setup-flow) survives restarts. **`DEF9_SITE_DEV_URL`** is the same for the modules' [sites](sites.md). `def9 develop` sets all three, so the reference leaves them out.

## The sample app

`bun run start:api` and `bun run seed:sample` load `apps/sample/.env` when it exists. Copy [`.env.example`](../../apps/sample/.env.example) to start. `.env` files stay out of git.
