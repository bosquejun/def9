# Def9

Def9 (pronounced "define") is a TypeScript framework for SaaS apps: install auth, teams, billing and an admin as modules instead of maintaining a boilerplate.

A module can bring its own database tables, API, permissions and admin screens, all typed from one Zod contract, and you write your own the same way. The sample in this repository combines authentication, organizations, feedback and a React admin on Fastify and SQLite.

Def9 is a developer preview, so its APIs can still change. To start an app from [the packages on npm](https://www.npmjs.com/org/def9), with Node 24 or newer, run

```sh
npx @def9/cli create my-app
```

The [install guide](https://def9.dev/docs/install) takes it from there, and the [release notes](https://github.com/bosquejun/def9/releases) say what changed in each version. The rest of this page is about working in this repository. See the [preview scope](docs/specs/v0.1/README.md), [verification log](docs/milestones/v0.1.md) and [architecture](docs/def9/architecture.md).

Run `bun run check:recovery` to verify SQLite backups with disposable data. See [recovery and invitation walkthrough](docs/def9/recovery.md).

## Running the sample app

Use Node 24 or newer and the Bun version in the root package manifest. From the repository root, run

```sh
bun install --frozen-lockfile
bun run start:api
```

In a second terminal, run

```sh
bun run dev --filter=@def9/web
```

1. Open [first-admin setup](http://localhost:5173/setup) on a fresh database. Enter the one-time token from the API terminal and choose your credentials. On an existing database, [sign in](http://localhost:5173/sign-in).
2. Create an organization and add a feedback item. Create a second organization and check that its board starts empty. Switch back to the first board to see your item.
3. Open [the admin](http://localhost:39490/admin) with the same account. Choose the organization to view its feedback. For an unauthenticated smoke check, run `curl http://127.0.0.1:39490/api/health`.

Feedback requests need both a session and a `Def9-Tenant` header. The React app sends both. A missing session gives 401. A missing selection for a signed-in caller gives 400.

By default the database is `apps/sample/.data/app.sqlite`. Copy `apps/sample/.env.example` to `apps/sample/.env` for [configuration](docs/def9/environment.md). Use a separate `DEF9_SQLITE_PATH` for disposable data. For API hot reload use `bun run dev --filter=@def9/sample`.

Optional demo rows from `bun run seed:sample` are existing data, from before the app had organizations. The admin shows them under **All organizations**. [Adopt existing data](docs/def9/organizations.md#upgrading-a-single-tenant-app) to make it a membership. New organizations always start empty.

### Fresh single-tenant and multi-tenant samples

`apps/sample` started as a single-tenant app and gained organizations later, so it carries that upgrade in its migrations. Two smaller samples start from an empty database instead, with no migrations of their own.

| Sample                                                        | Modules                                       | Admin                          |
| ------------------------------------------------------------- | --------------------------------------------- | ------------------------------ |
| [Single-tenant](apps/sample-single-tenant/src/def9.config.ts) | auth, feedback, admin                         | `http://localhost:39470/admin` |
| [Multi-tenant](apps/sample-multi-tenant/src/def9.config.ts)   | auth, organizations, feedback, billing, admin | `http://localhost:39480/admin` |

```sh
bun run --filter @def9/sample-single-tenant start
bun run --filter @def9/sample-multi-tenant start
```

Each logs the setup path for its first admin. Add it to the address, as in `http://localhost:39470/admin/auth/setup#token=…`. Delete the app's `.data` folder to start over. For hot reload use `bunx turbo dev --filter=@def9/sample-single-tenant`, or the other name, one at a time. Browsers share cookies between ports, so signing in to one on `localhost` signs you out of the other. Use a private window to have both open.

Both offer paid plans and sign-in with Google and GitHub, which stay off until their keys are set. In the single-tenant sample each person has a subscription, and in the multi-tenant one each organization does. Set the keys from [Connect Stripe](https://def9.dev/docs/billing/stripe) and [Google and GitHub](https://def9.dev/docs/auth/google-and-github) in the app's `.env`, or under **Environment** on Render.

### Next.js sample

[`apps/sample-nextjs`](apps/sample-nextjs) is a Next.js app with its own pages, sign-in and Def9's API in one. It uses `@def9/nextjs`, which isn't released yet.

### Deploy the fresh samples to Render

[`render.yaml`](render.yaml) deploys both fresh samples to Render's free plan, each as its own service. A service without `DEF9_POSTGRES_URL` loses its data on every deploy, restart or sleep. To keep it, create one Postgres database per service and set each address under **Environment** in Render. Then open `/admin/auth/setup` on the service and create the first admin with its `DEF9_AUTH_SETUP_TOKEN` from the same page.

## Build your own feature

Run `bun run dev --filter=@def9/docs-site` and open [the documentation](http://localhost:3010/docs). Follow [Build a waitlist module](apps/docs/content/docs/%28guide%29/waitlist.mdx) to add a second feature with a public form endpoint, permission-protected list, migration and typed client. The package check compiles the tutorial and exercises its API against SQLite.

## Inspect an app

After building the workspace, run these commands from the repository root. Each compiles the sample and evaluates its config without starting the server.

```sh
cd apps/sample
node ../cli/bin/def9.mjs check
node ../cli/bin/def9.mjs describe
```

The [sample config](apps/sample/src/def9.config.ts) installs the [feedback module](packages/modules/feedback/src/index.ts). Its lazy server loader registers handlers that delegate to a [service](packages/modules/feedback/src/server/services.ts).

The build generates `dist/server.js` from the standard Def9 entry. Add `src/server.ts` to use a custom entry. The same start command runs either entry.

See the [REST API standards](docs/api-standards.md) for route naming, resource conventions, and response envelopes.

The feedback module belongs to the sample and isn't one of Def9's built-in modules. The sample keeps its [existing migrations](apps/sample/migrations) and uses [app-managed storage](docs/def9/data-layer.md#migrations) to preserve existing boards.

### Admin

The sample installs [`@def9/admin`](docs/def9/admin.md), so `bun run start:api` also serves an admin at `http://localhost:39490/admin`. On a new database, open the setup link that the API logs to create the first admin. After editing `packages/modules/feedback/src/admin`, rebuild the package and the sample with `bun run build`.

### Billing

The sample sells three plans with [`@def9/billing`](docs/def9/billing.md). Without a Stripe key everyone stays on the free one. To click through paying, switching and canceling without a Stripe account, run

```sh
bun run build --filter=@def9/sample
node scripts/try-billing.mjs
```

It starts a copy of the sample with a stand-in for Stripe and customers in every state, prints the accounts to sign in with, and removes everything when you stop it.

### Google and GitHub

People can sign in to the sample with Google and GitHub once you [register it there and set the keys](https://def9.dev/docs/auth/google-and-github). To try it without that, run

```sh
bun run build --filter=@def9/sample
node scripts/try-sign-in.mjs
```

It starts a copy of the sample with a stand-in for both and some made-up accounts, and removes everything when you stop it.

### Web app

`apps/web` is a React app that uses the sample's API through [`@def9/client`](docs/def9/client.md). Start the API, then run this in another terminal and open `http://localhost:5173`.

```sh
bun run dev --filter=@def9/web
```

On a new database, create the first admin at `/setup`, with the token at the end of the link the API logs. Vite forwards `/api` to `http://127.0.0.1:39490`. Set `DEF9_WEB_API_URL` to use another address. In Safari, also set `DEF9_SECURE_COOKIES=false` for the API.

### API reference

The sample serves an interactive Scalar API reference after startup. Open
[the API reference](http://127.0.0.1:39490/api/docs/) or fetch the generated
[OpenAPI JSON](http://127.0.0.1:39490/api/docs/openapi.json) or
[YAML](http://127.0.0.1:39490/api/docs/openapi.yaml).

In another Def9 app, set `fastify({ scalar: true })` in `def9.config.ts` to
enable the reference. Pass an options object to customize the route and API
metadata.

```ts
fastify({
  scalar: {
    routePrefix: "/api/reference",
    title: "Feedback API",
    version: "1.0.0",
  },
})
```

The reference is off by default. The OpenAPI document follows the mounted REST
paths, including those declared in the module contract, and projects the operation contracts and response
envelopes from Zod. Query parameters are generated for named input fields.
Custom Zod checks and transforms still run on the server.

The reference groups endpoints by the title-cased module ID. Add a `label` to
a `query()` or `mutation()` in its contract to set the endpoint name. Def9
uses the title-cased operation name when the label is omitted, and names a
resource's endpoints like "List Items" and "Get Item". Use `description` for
details about what the endpoint does. A badge on each endpoint shows who can
call it: "Public", "Signed in", or the full name of the permission it requires.

## First sign-in

The first setup token lasts an hour. It comes after `#token=` in the link that the API logs. A restart issues a fresh one until setup is complete. Sign-up and sign-in stay off until then. See [first start](docs/def9/auth.md#first-start-system-admin-setup) for setup options.

If you prefer a terminal, use a fresh database instead of repeating the browser setup. For plain HTTP on localhost, start the development API with `DEF9_SECURE_COOKIES=false bun run start:api`. Keep secure cookies enabled on deployed systems. In another terminal run the following with the local setup token and a unique test password.

```sh
api=http://127.0.0.1:39490/api/v1
cookies=$(mktemp)
curl -fsS "$api/auth/setup" -c "$cookies" -H 'content-type: application/json' \
  -d '{"token":"TOKEN_FROM_LOG","email":"you@example.com","password":"REPLACE_WITH_TEST_PASSWORD"}'
org=$(curl -fsS "$api/organizations" -b "$cookies" -H 'content-type: application/json' \
  -d '{"name":"My team"}' | node -p 'JSON.parse(require("node:fs").readFileSync(0,"utf8")).data.id')
curl -fsS "$api/feedbacks" -b "$cookies" -H "Def9-Tenant: $org" \
  -H 'content-type: application/json' -d '{"title":"My first idea"}'
curl -fsS "$api/feedbacks?limit=1" -b "$cookies" -H "Def9-Tenant: $org"
rm -f "$cookies"
```

## Running the CLI

From the repository root, run `bun run cli` for the interactive menu or `bun run cli --help` for command help. Commands use the current directory. After building the sample, run `./node_modules/.bin/def9 tui` from `apps/sample` to work on that app.

The CLI displays the Blueprint Def9 logo in Unicode half-blocks. Narrow terminals get a compact mark with `def9.` in plain text.

Run `def9 develop` from a Def9 app directory to start its API and watch `src/`, `migrations/`, `.env`, `package.json`, and TypeScript configs. Def9 compiles the app, prepares the server entry, and restarts the API after a successful rebuild. A failed build leaves the current process running while Def9 waits for the next change.

Run `def9 build` for production. Both commands use the app's `build:source` script to emit compiled files. The sample maps its `build` script to `def9 build`, so `bun run build --filter=@def9/sample` produces the deployable server entry at `dist/server.js`. For apps with an existing standalone `build` script, Def9 can also use that script to compile the app.

Run `def9 migrate` after the build to apply pending migrations, or `def9 migrate status` to list them. `def9 migrate new <name>` writes a migration for what changed in your models. With `NODE_ENV=production`, the app refuses to start while any are pending. See [Applying migrations](docs/def9/data-layer.md#applying-migrations).

## Contributing

Run `bun run build`, then `node scripts/check-preview-packages.mjs` to check the archive layout outside this checkout. Run `bun run lint`, `bun run typecheck`, `bun run test` and `bun run test:bun` to reproduce the main checks. `bun run test:postgres` runs the database suites on Postgres and needs Docker. HTTP integration tests need permission to listen on localhost.

Add shared components from `packages/ui` with `npx shadcn@latest add <name>`. Keep existing files when prompted. Follow [the design system](DESIGN.md) and import components from `@def9/ui/components`.

## License

[MIT](LICENSE)
