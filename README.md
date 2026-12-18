# shadcn/ui monorepo template

This is a Vite monorepo template with shadcn/ui.

Def9 development progress is tracked in the [v0.1 milestone](docs/milestones/v0.1.md).

## Running the sample app

Run the example from the repo root with Node 24 or newer. Fastify listens at `http://127.0.0.1:39490` by default. The SQLite database defaults to `apps/sample/.data/app.sqlite`. Set `DEF9_SQLITE_PATH` to use another file. Copy `apps/sample/.env.example` to `apps/sample/.env` to set this and the other [environment variables](docs/def9/environment.md).

For development with automatic API refresh, run `bun run dev --filter=@def9/sample` from the repo root. Restarting the API uses the same SQLite file.

The sample uses one Kysely migration to create an empty feedback table. To add demo feedback, run `bun run seed:sample` from the repo root. The seed command applies pending migrations and can be rerun without duplicating rows or overwriting edits. If your sample database was created with the earlier statement format, set `DEF9_SQLITE_PATH` to a fresh file for the Kysely baseline. The earlier `apps/sample/.data/def9.sqlite` database remains available as a separate file.

```sh
bun run start:api
```

In another terminal, list feedback. After seeding, use an `id` from the response to fetch that record.

```sh
curl 'http://127.0.0.1:39490/api/v1/feedbacks?limit=1'
curl 'http://127.0.0.1:39490/api/v1/feedbacks/YOUR_FEEDBACK_ID'
```

The terminal running the API prints a log line when a REST request completes, such as `GET /api/v1/feedbacks 401`.

The sample config imports the feedback module. `createApp(config)` applies the app’s root migrations, then discovers the module’s default `defineHandlers()` export under `dist/modules/` relative to the app’s working directory. The service reads data through the Zod-typed `model()` API. [`def9.config.ts`](apps/sample/src/def9.config.ts) · [Feedback service](apps/sample/src/modules/feedback/server/services.ts)

The build generates `dist/server.js` from the standard Def9 entry. Add `src/server.ts` to use a custom entry. The same start command runs either entry.

See the [REST API standards](docs/api-standards.md) for route naming, resource conventions, and response envelopes.

```text
apps/sample/
├── migrations/
│   └── 0001_init.ts
└── src/
    ├── def9.config.ts
    ├── seed.ts
    └── modules/feedback/
        ├── contract.ts
        ├── index.ts
        ├── admin/
        │   ├── index.ts
        │   └── …pages and widgets
        └── server/
            ├── handlers.ts
            ├── models.ts
            └── services.ts
```

### Admin

The sample installs [`@def9/admin`](docs/def9/admin.md), so `bun run start:api` also serves an admin at `http://localhost:39490/admin`. On a new database, its sign-in screen lets you create the first admin with the token the API logs. With `bun run dev --filter=@def9/sample`, the admin reloads as you edit `apps/sample/src/modules/feedback/admin`.

### Web app

`apps/web` is a React app that uses the sample's API through [`@def9/client`](docs/def9/client.md). Start the API, then run this in another terminal and open `http://localhost:5173`.

```sh
bun run dev --filter=@def9/web
```

On a new database, create the first admin at `/setup` with the token the API logs. Vite forwards `/api` to `http://127.0.0.1:39490`. Set `DEF9_WEB_API_URL` to use another address. In Safari, also set `DEF9_SECURE_COOKIES=false` for the API.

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

The feedback endpoints need a signed-in user. On its first start, the sample logs a setup token that lasts an hour. Use it to create the system admin account. Sign-up and sign-in stay off until then, and a restart issues a new token.

```sh
curl http://127.0.0.1:39490/api/v1/auth/setup -c cookies.txt \
  -H 'content-type: application/json' \
  -d '{"token":"TOKEN_FROM_LOG","email":"you@example.com","password":"a long password"}'
```

See [First start](docs/def9/auth.md#first-start-system-admin-setup) to set the token yourself.

## Running the CLI

From the repository root, run `bun run cli` for the interactive menu or `bun run cli --help` for command help. Commands use the current directory. After building the sample, run `./node_modules/.bin/def9 tui` from `apps/sample` to work on that app.

The CLI displays the Blueprint Def9 logo in Unicode half-blocks. Narrow terminals get a compact mark with `def9.` in plain text.

Run `def9 develop` from a Def9 app directory to start its API and watch `src/`, `migrations/`, `.env`, `package.json`, and TypeScript configs. Def9 compiles the app, prepares the server entry, and restarts the API after a successful rebuild. A failed build leaves the current process running while Def9 waits for the next change.

Run `def9 build` for production. Both commands use the app's `build:source` script to emit compiled files. The sample maps its `build` script to `def9 build`, so `bun run build --filter=@def9/sample` produces the deployable server entry at `dist/server.js`. For apps with an existing standalone `build` script, Def9 can also use that script to compile the app.

Run `def9 migrate` after the build to apply pending migrations, or `def9 migrate status` to list them. `def9 migrate new <name>` writes a migration for what changed in your models. With `NODE_ENV=production`, the app refuses to start while any are pending. See [Applying migrations](docs/def9/data-layer.md#applying-migrations).

## Adding components

To add components to your app, run the following command at the root of your `web` app:

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

This will place the ui components in the `packages/ui/src/components` directory.

## Using components

To use the components in your app, import them from the `ui` package.

```tsx
import { Button } from "@def9/ui/components/button"
```
