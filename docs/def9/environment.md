# Environment variables

Def9 reads a few settings from the environment so a deployment can change them without editing `def9.config.ts`. A value set in the config always wins over its variable. An unset or empty variable falls back to the default.

Each module, provider, and the app declare the variables they read as a Zod schema with `defineEnv()`. `defineConfig` checks every declaration together, so one run lists every invalid or missing variable. Each error names the variable and the rule it broke, never its value. At startup, `createApp` warns about any set `DEF9_` variable that nothing declares, which usually means a typo.

| Variable                        | Declared by                         | Sets                                                                                                                       | Default              |
| ------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `DEF9_HOST`                     | `fastifyEnv`                        | `host`, the listen address                                                                                                 | `127.0.0.1`          |
| `DEF9_PORT`                     | `fastifyEnv`                        | `port`                                                                                                                     | `39490`              |
| `DEF9_SHUTDOWN_TIMEOUT_SECONDS`  | `fastifyEnv`                        | `shutdownTimeoutSeconds`: how long requests in progress may finish when the app stops, 0 to 600. See [Stopping the app](http.md#stopping-the-app) | `8` |
| `DEF9_TRUST_PROXY`              | `fastifyEnv`                        | `trustProxy`: addresses or CIDR ranges of the proxies in front of the app, separated by commas. See [Behind a proxy](security.md#behind-a-proxy) | off |
| `DEF9_SECURE_COOKIES`           | `restEnv`, included in `fastifyEnv` | `secureCookies`: always use the `__Host-def9_session` cookie with `Secure`, including behind a proxy that terminates HTTPS | on                   |
| `DEF9_DATABASE_MIGRATIONS`      | the core                            | `migrations`: `apply` pending migrations at startup, or `check` and refuse to start. See [Applying migrations](data-layer.md#applying-migrations) | `check` when `NODE_ENV` is `production`, else `apply` |
| `DEF9_ADMIN_DEV_URL`            | the core                            | Where `def9 develop` serves the [admin](admin.md#while-developing), so the app can redirect there. `def9 develop` sets it. Don't set it yourself. | unset |
| `DEF9_SQLITE_PATH`              | `sqliteEnv`                         | `sqlite({ filename })`, relative to the app's working directory                                                            | `.data/app.sqlite`   |
| `DEF9_AUTH_ALLOW_SIGN_UP`       | `authEnv`                           | `signUp`                                                                                                                   | `true`               |
| `DEF9_AUTH_SESSION_TTL_DAYS`    | `authEnv`                           | `session({ ttlDays })`, 1 to 400                                                                                           | `30`                 |
| `DEF9_AUTH_API_KEY_TTL_DAYS`      | `authEnv`                           | `bearer({ ttlDays })`: the longest an API key lasts, and the default for new ones, 1 to 400                              | `90`                 |
| `DEF9_AUTH_PASSWORD_MIN_LENGTH` | `authEnv`                           | `passwords.minLength`, 8 to 128                                                                                            | `10`                 |
| `DEF9_AUTH_PEPPER`              | `authEnv`                           | `pepper.secret`, at least 32 characters. **Secret.**                                                                       | none                 |
| `DEF9_AUTH_PEPPER_ID`           | `authEnv`                           | `pepper.id`                                                                                                                | `1`                  |
| `DEF9_AUTH_SETUP_TOKEN`         | `authEnv`                           | `setupToken`, which creates the first system admin, at least 32 characters. **Secret.**                                    | generated and logged |

Booleans accept `true`/`false`, `1`/`0`, `yes`/`no` and `on`/`off`. A pepper with an earlier key to keep, for rotation, is set in the config with `auth({ pepper: { id, secret, previous } })`. See [Pepper](auth.md#pepper).

Session cookies are secure by default. Set `DEF9_SECURE_COOKIES=false` only for local development over plain HTTP in a browser that refuses `Secure` cookies on `http://localhost`, such as Safari. Chrome and Firefox accept them there, so most development needs no change. With it off, plain-HTTP requests use `def9_session` without `Secure`. HTTPS requests still get the `__Host-` cookie. Never turn it off in production.

## CLI display

Set `DEF9_CLI_NO_BANNER=1` to hide the banner or `DEF9_CLI_NO_ANIMATION=1` to disable the menu's banner animation and the build spinner. `NO_COLOR` disables color, dim styling, and animation. The CLI hides the banner in CI and when stdout is redirected.

## Declaring your own variables

A module declares its variables in `defineModule({ env })`, next to `options`. They belong to the module, never the contract: clients import the contract, and it feeds the public OpenAPI document. The declaration holds only names and rules. Def9 reads the values on the server.

```ts
import { defineEnv, defineModule, envBoolean, envInt } from "def9"
import { z } from "zod"

export const billingEnv = defineEnv({
  DEF9_BILLING_ENABLED: envBoolean.optional(),
  DEF9_BILLING_RETRIES: envInt({ min: 0, max: 10 }).optional(),
  DEF9_BILLING_API_KEY: z.string().min(32).meta({ secret: true }),
})

const billing = defineModule({
  id: "billing",
  contract,
  env: billingEnv,
  options: z.object({
    // The config wins; the variable fills in when the config leaves it out.
    enabled: z
      .boolean()
      .default(() => billingEnv.values().DEF9_BILLING_ENABLED ?? false),
  }),
})
```

- Mark a variable `.optional()` unless the module can't run without it. A required variable that is unset fails the config check.
- `values()` returns the set, valid variables. Invalid ones are left out, so defaults still resolve, and the config check reports them.
- `envBoolean` accepts `true`/`false`, `1`/`0`, `yes`/`no` and `on`/`off`. `envInt({ min, max })` parses a whole number in range.
- Name module variables `DEF9_<MODULE>_<SETTING>`.

Providers declare theirs as an `env` field, as `fastify()` does with `fastifyEnv`. The app declares what its own config reads with `defineConfig({ env })`.

## The sample app

`bun run start:api` and `bun run seed:sample` load `apps/sample/.env` when it exists. Copy [`.env.example`](../../apps/sample/.env.example) to start. `.env` files stay out of git.
