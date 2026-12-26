// Creates an app on SQLite with npm, then follows the site's Postgres page to
// switch it, back it up and restore it. Needs Docker. Def9 packages come from
// local-registry.mjs, outside this checkout.
import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import {
  existsSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { apiClient, startServer } from "./app-server.mjs"
import { codeBlocks, pageFiles } from "./docs-pages.mjs"
import { startPostgres } from "./postgres-server.mjs"

const registryProcess = spawn(process.execPath, [
  fileURLToPath(new URL("./local-registry.mjs", import.meta.url)),
  "0",
])
registryProcess.stderr.pipe(process.stderr)
async function registryUrl() {
  for await (const chunk of registryProcess.stdout) {
    const url = /http:\/\/127\.0\.0\.1:\d+\//.exec(chunk)?.[0]
    if (url) return url
  }
  throw new Error("The local registry didn't start. Run bun run build first.")
}

const root = realpathSync(mkdtempSync(join(tmpdir(), "def9-postgres-")))
const app = join(root, "my-app")
const token = randomUUID()
const account = { email: "you@example.com", password: randomUUID() }
let postgres
try {
  const [registry, server] = await Promise.all([registryUrl(), startPostgres()])
  postgres = server
  const cache = fileURLToPath(
    new URL("../node_modules/.cache/def9-npm/", import.meta.url)
  )
  // npx reuses an installed CLI of the same version, which would be an old build.
  rmSync(join(cache, "_npx"), { recursive: true, force: true })
  const env = {
    PATH: process.env.PATH.split(delimiter)
      .filter((dir) => !existsSync(join(dir, "bun")))
      .join(delimiter),
    HOME: root,
    npm_config_registry: registry,
    npm_config_cache: cache,
    npm_config_audit: "false",
    npm_config_fund: "false",
    npm_config_update_notifier: "false",
    DEF9_TELEMETRY_DISABLED: "true",
  }
  const run = async (cwd, cmd, ...args) => {
    console.log("$", cmd, ...args)
    const { stdout } = await promisify(execFile)(cmd, args, {
      cwd,
      env,
      timeout: 120_000,
    })
    return stdout
  }
  const start = (more) => startServer({ cwd: app, token, env: more })

  await run(root, "npx", "--yes", "@def9/cli", "create", "my-app")
  await run(app, "npm", "run", "build")
  const before = await start()
  await before.close()

  // The page's commands and files, as a reader would copy them.
  const [install] = codeBlocks("postgres").filter(({ code }) =>
    code.startsWith("npm install")
  )
  await run(app, ...install.code.trim().split(" "))
  const files = pageFiles("postgres")
  assert.deepEqual([...files.keys()], ["src/def9.config.ts", ".env"])
  for (const [file, code] of files)
    writeFileSync(
      join(app, file),
      code.replace(/postgres:\/\/\S+/, postgres.url)
    )
  await run(app, "npm", "run", "build")
  assert.match(await run(app, "npx", "--no", "def9", "migrate"), /auth/)
  assert.match(
    await run(app, "npx", "--no", "def9", "migrate", "status"),
    /database matches its migrations/
  )

  const production = { NODE_ENV: "production" }
  const switched = await start({
    ...production,
    DEF9_POSTGRES_URL: postgres.url,
  })
  await apiClient(switched.base)("auth/setup", { ...account, token })

  // Backed up while the app runs.
  const local = (database) => `postgres://postgres@/${database}`
  const [dump, restore] = codeBlocks("postgres")
    .map(({ code }) => code.trim())
    .filter((code) => code.startsWith("pg_"))
  const tool = (command, address) =>
    postgres.tool(
      "sh",
      "-c",
      `cd /tmp && ${command.replace(/"\$\w+_POSTGRES_URL"/, address)}`
    )
  tool(dump, local("postgres"))
  await switched.close()
  postgres.tool("createdb", "--username=postgres", "restored")
  tool(restore, local("restored"))
  const url = new URL(postgres.url)
  url.pathname = "/restored"
  const restored = await start({ ...production, DEF9_POSTGRES_URL: url.href })
  const { user } = await apiClient(restored.base)("auth/sign-in", account)
  assert.equal(user.email, account.email)
  await restored.close()
  console.log(
    "An app made on SQLite followed the Postgres page, started, and signed in from a restored backup."
  )
} finally {
  registryProcess.kill()
  postgres?.stop()
  rmSync(root, { recursive: true, force: true })
}
