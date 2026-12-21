# Local npm installation evidence

The December 19 preview checkpoint passed on macOS arm64 with Node 26.15.1 and npm 11.21.3. A loopback registry served eleven Bun-packed Def9 archives, cached npm tarballs and repacked third-party dependencies from the global Bun cache. Both projects used npm outside the repository, with no workspace links or Bun executable on the consumer path. No public packages were published.

The [smoke test](../../scripts/check-npm-install.mjs) exited successfully. An earlier assertion failed because omitting dev dependencies alone retained React as an optional peer. The production check omitted both dev and optional dependencies. Fastify emitted a deprecation warning for its logging option. The separate browser bundle test used the installed project.

## December 21 documentation site

`bun run check:install` passed on Node 26.15.1 with npm 11.21.3. It now follows the [install guide](../../apps/docs/content/docs/%28guide%29/install.mdx) and [waitlist tutorial](../../apps/docs/content/docs/%28guide%29/waitlist.mdx) as written. It ran every `npm` and `npx` command on the site, sent the pages' `curl` requests with secure cookies on, and ran the tutorial's typed client. Def9 packages came from [local-registry.mjs](../../scripts/local-registry.mjs) and the rest from npm.

## December 20 feedback upgrade

The [updated smoke test](../../scripts/check-npm-install.mjs) passed with twelve packed archives. Both projects installed feedback. The first created and read feedback before adding organizations. After adoption, the original account read the same ID. Each organization returned 404 for the other's item. The existing project started without React after a production install.

<details>
<summary>December 20 installation log</summary>

```text
Node v26.15.1
$ npm --version
11.21.3
$ npx --yes @def9/cli@0.0.1 create demo
Created <temp>/demo
Running npm install def9@0.0.1 @def9/auth@0.0.1 @def9/fastify@0.0.1 @def9/sqlite@0.0.1 fastify@5 zod@4

added 71 packages in 2s
Running npm install -D @def9/cli@0.0.1 @types/node@24 typescript@6

added 45 packages in 3s
Created src/def9.config.ts
Created tsconfig.json
Added node_modules, dist, .data, .env to .gitignore

Start the API with npm run dev. The first start logs how to create the system admin.
$ npx --no def9 add feedback
Running npm install @def9/feedback@0.0.1

added 1 package in 416ms
@def9/feedback registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 add feedback
@def9/feedback registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 init
Kept src/def9.config.ts

Start the API with npm run dev. The first start logs how to create the system admin.
$ npm run build

> build
> def9 build


> build:source
> tsc -p tsconfig.json

$ npx --no def9 migrate
Applied 8 migrations:
  auth/0001_init
  auth/0002_token_expiry
  auth/0003_roles
  auth/0004_password_resets
  auth/0005_api_keys
  auth/0006_app_api_keys
  auth/0007_session_details
  feedback/0001_init
Source change restarted the development server
develop and first admin setup passed
$ npx --no def9 add organizations
Running npm install @def9/organizations@0.0.1

added 1 package in 142ms
@def9/organizations registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 add organizations
@def9/organizations registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 add admin
Running npm install @def9/admin@0.0.1

added 277 packages in 20s
@def9/admin registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 add admin
@def9/admin registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 check

> build:source
> tsc -p tsconfig.json

Configuration valid (4 modules, 52 operations).
$ npx --no def9 describe

> build:source
> tsc -p tsconfig.json

$ npm run build

> build
> def9 build


> build:source
> tsc -p tsconfig.json

Built the admin for /admin
$ npx --no def9 migrate
Applied 1 migration:
  organizations/0001_init
$ npx --no def9 migrate
No pending migrations.
$ npx --no def9 migrate status
No pending migrations.
The database matches its migrations.
Feedback retained its ID after adoption and stayed isolated
Built admin served and original account signed in
@def9/admin 0.0.1
@def9/admin-kit 0.0.1
@def9/auth 0.0.1
@def9/cli 0.0.1
@def9/client 0.0.1
@def9/fastify 0.0.1
@def9/feedback 0.0.1
@def9/http 0.0.1
@def9/organizations 0.0.1
@def9/sqlite 0.0.1
@def9/ui 0.0.0
def9 0.0.1
$ npx --yes @def9/cli@0.0.1 init
Running npm install def9@0.0.1 @def9/auth@0.0.1 @def9/fastify@0.0.1 @def9/sqlite@0.0.1 fastify@5 zod@4

added 71 packages in 886ms
Running npm install -D @def9/cli@0.0.1 @types/node@24 typescript@6

added 45 packages in 795ms
Created src/def9.config.ts
Created tsconfig.json
Kept your dev script. Def9's is: def9 develop
Added node_modules, dist, .data, .env to .gitignore

Start the API with npx def9 develop. The first start logs how to create the system admin.
$ npx --no def9 add feedback
Running npm install @def9/feedback@0.0.1

added 1 package in 122ms
@def9/feedback registered in src/def9.config.ts. Run def9 check to validate the app.
$ npm run build

> build
> def9 build


> build:source
> tsc -p tsconfig.json

$ npm ci --omit=dev --omit=optional

added 72 packages in 1s
$ node --input-type=module -e import { createApp } from "def9/server"
    import config from "./dist/def9.config.js"
    const app = createApp(config)
    const url = await app.start()
    try {
      if ((await fetch(url + "/api/health")).status !== 200) throw Error("Unhealthy headless server")
    } finally { await app.close() }
Create your system admin account: POST /api/v1/auth/setup with your email, password, and the configured setup token. Sign-up and sign-in are off until then. { moduleId: 'auth' }
(node:2410) [FSTDEP023] FastifyDeprecation: disableRequestLogging option is deprecated. Use the logController option with disableRequestLogging or isLogDisabled override instead. The disableRequestLogging top-level option will be removed in `fastify@6`.
(Use `node --trace-warnings ...` to show where the warning was created)
Server listening at http://127.0.0.1:61298 { framework: 'fastify' }
Existing project kept its dev script. Headless server passed its health check without React.
```

</details>

## December 19 installation output

```text
Node v26.15.1
$ npm --version
11.21.3
$ npx --yes @def9/cli@0.0.1 create demo
Created <temp>/demo
Running npm install def9@0.0.1 @def9/auth@0.0.1 @def9/fastify@0.0.1 @def9/sqlite@0.0.1 fastify@5 zod@4

added 71 packages in 826ms
Running npm install -D @def9/cli@0.0.1 @types/node@24 typescript@6

added 45 packages in 750ms
Created src/def9.config.ts
Created tsconfig.json
Added node_modules, dist, .data, .env to .gitignore

Start the API with npm run dev. The first start logs how to create the system admin.
$ npx --no def9 init
Kept src/def9.config.ts

Start the API with npm run dev. The first start logs how to create the system admin.
$ npm run build

> build
> def9 build


> build:source
> tsc -p tsconfig.json

$ npx --no def9 migrate
Applied 7 migrations:
  auth/0001_init
  auth/0002_token_expiry
  auth/0003_roles
  auth/0004_password_resets
  auth/0005_api_keys
  auth/0006_app_api_keys
  auth/0007_session_details
Source change restarted the development server
develop and first admin setup passed
$ npx --no def9 add organizations
Running npm install @def9/organizations@0.0.1

added 1 package in 126ms
@def9/organizations registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 add organizations
@def9/organizations registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 add admin
Running npm install @def9/admin@0.0.1

added 277 packages in 7s
@def9/admin registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 add admin
@def9/admin registered in src/def9.config.ts. Run def9 check to validate the app.
$ npx --no def9 check

> build:source
> tsc -p tsconfig.json

Configuration valid (3 modules, 49 operations).
$ npx --no def9 describe

> build:source
> tsc -p tsconfig.json

$ npm run build

> build
> def9 build


> build:source
> tsc -p tsconfig.json

Built the admin for /admin
$ npx --no def9 migrate
Applied 1 migration:
  organizations/0001_init
$ npx --no def9 migrate
No pending migrations.
$ npx --no def9 migrate status
No pending migrations.
The database matches its migrations.
Built admin served and original account signed in
@def9/admin 0.0.1
@def9/admin-kit 0.0.1
@def9/auth 0.0.1
@def9/cli 0.0.1
@def9/client 0.0.1
@def9/fastify 0.0.1
@def9/http 0.0.1
@def9/organizations 0.0.1
@def9/sqlite 0.0.1
@def9/ui 0.0.0
def9 0.0.1
$ npx --yes @def9/cli@0.0.1 init
Running npm install def9@0.0.1 @def9/auth@0.0.1 @def9/fastify@0.0.1 @def9/sqlite@0.0.1 fastify@5 zod@4

added 71 packages in 859ms
Running npm install -D @def9/cli@0.0.1 @types/node@24 typescript@6

added 45 packages in 737ms
Created src/def9.config.ts
Created tsconfig.json
Kept your dev script. Def9's is: def9 develop
Added node_modules, dist, .data, .env to .gitignore

Start the API with npx def9 develop. The first start logs how to create the system admin.
$ npm run build

> build
> def9 build


> build:source
> tsc -p tsconfig.json

$ npm ci --omit=dev --omit=optional

added 71 packages in 1s
$ node --input-type=module -e import { createApp } from "def9/server"
    import config from "./dist/def9.config.js"
    const app = createApp(config)
    const url = await app.start()
    try {
      if ((await fetch(url + "/api/health")).status !== 200) throw Error("Unhealthy headless server")
    } finally { await app.close() }
Create your system admin account: POST /api/v1/auth/setup with your email, password, and the configured setup token. Sign-up and sign-in are off until then. { moduleId: 'auth' }
(node:65573) [FSTDEP023] FastifyDeprecation: disableRequestLogging option is deprecated. Use the logController option with disableRequestLogging or isLogDisabled override instead. The disableRequestLogging top-level option will be removed in `fastify@6`.
(Use `node --trace-warnings ...` to show where the warning was created)
Server listening at http://127.0.0.1:52244 { framework: 'fastify' }
Existing project kept its dev script. Headless server passed its health check without React.

✔ the client and a contract bundle for a browser without server code (62.69625ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 180.413958

```
