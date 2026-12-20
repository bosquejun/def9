// Run against a disposable local npm registry containing the packed Def9
// packages and their third-party dependencies. No workspace imports or links.
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

const registry = new URL(process.argv[2])
assert.equal(registry.hostname, "127.0.0.1", "Use a local test registry")
const { version } = JSON.parse(
  readFileSync(new URL("../apps/cli/package.json", import.meta.url))
)
const root = realpathSync(mkdtempSync(join(tmpdir(), "def9-npm-")))
const app = join(root, "demo")
const env = {
  PATH: process.env.PATH.split(delimiter)
    .filter(
      (dir) => !existsSync(join(dir, "bun")) && !dir.includes("node_modules")
    )
    .join(delimiter),
  HOME: root,
  npm_config_registry: registry.href,
  npm_config_cache: join(root, "cache"),
  npm_config_audit: "false",
  npm_config_fund: "false",
  npm_config_fetch_retries: "0",
  npm_config_update_notifier: "false",
  DEF9_AUTH_SETUP_TOKEN: randomUUID(),
  DEF9_PORT: "0",
  DEF9_SECURE_COOKIES: "false",
  CHOKIDAR_USEPOLLING: "true",
}
const read = (path) => readFileSync(join(app, path), "utf8")
function run(cwd, cmd, ...args) {
  console.log("$", cmd, ...args)
  const output = execFileSync(cmd, args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    timeout: 120000,
  })
  if (!args.includes("describe"))
    process.stdout.write(output.replaceAll(root, "<temp>"))
  return output
}
const cli = (...args) => run(app, "npx", "--no", "def9", ...args)
const bootstrap = (cwd, ...args) =>
  run(cwd, "npx", "--yes", "@def9/cli@" + version, ...args)

const account = { email: "owner@example.test", password: randomUUID() }
let priorId
async function verifyBoard(url, cookie, develop) {
  async function request(path, status, tenant, body) {
    const headers = { cookie }
    if (tenant) headers["def9-tenant"] = tenant
    if (body) headers["content-type"] = "application/json"
    const response = await fetch(url + "/api/v1/" + path, {
      method: body ? "POST" : "GET",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    })
    assert.equal(response.status, status, path)
    return (await response.json()).data
  }
  if (develop) {
    const item = await request("feedbacks", 201, undefined, {
      title: "Prior work",
    })
    priorId = item.id
    assert.deepEqual(
      (await request("feedbacks", 200)).map((row) => row.id),
      [priorId]
    )
    assert.equal(
      (await request("feedbacks/" + priorId, 200)).title,
      "Prior work"
    )
    return
  }
  await request("feedbacks", 400)
  const original = await request(
    "organizations/default/adopt",
    200,
    undefined,
    { name: "Original" }
  )
  const other = await request("organizations", 201, undefined, {
    name: "Other",
  })
  assert.deepEqual(
    (await request("feedbacks", 200, original.id)).map((row) => row.id),
    [priorId]
  )
  assert.deepEqual(await request("feedbacks", 200, other.id), [])
  await request("feedbacks/" + priorId, 404, other.id)
  assert.equal(
    (await request("feedbacks/" + priorId, 200, original.id)).title,
    "Prior work"
  )
  const created = await request("feedbacks", 201, other.id, {
    title: "Other work",
  })
  await request("feedbacks/" + created.id, 404, original.id)
  console.log("Feedback retained its ID after adoption and stayed isolated")
}

async function verifyServer(develop) {
  const server = spawn(
    process.execPath,
    develop
      ? ["node_modules/@def9/cli/bin/def9.mjs", "develop"]
      : ["dist/server.js"],
    { cwd: app, env }
  )
  const closed = once(server, "close")
  let log = ""
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => {
      log += chunk
    })
  async function listening() {
    const deadline = Date.now() + 30000
    while (
      !log.includes("Def9 API listening at ") &&
      server.exitCode === null &&
      Date.now() < deadline
    )
      await delay(100)
    const url = log.match(
      /Def9 API listening at (http:\/\/127\.0\.0\.1:\d+)/
    )?.[1]
    assert.ok(url, log.replaceAll(env.DEF9_AUTH_SETUP_TOKEN, "<redacted>"))
    return url
  }
  try {
    let url = await listening()
    if (develop) {
      log = ""
      writeFileSync(join(app, "src/def9.config.ts"), "\n// Restart check\n", {
        flag: "a",
      })
      url = await listening()
      console.log("Source change restarted the development server")
    }
    const response = await fetch(
      url + "/api/v1/auth/" + (develop ? "setup" : "sign-in"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          develop ? { ...account, token: env.DEF9_AUTH_SETUP_TOKEN } : account
        ),
        signal: AbortSignal.timeout(5000),
      }
    )
    assert.equal(response.status, 200)
    await verifyBoard(
      url,
      response.headers.getSetCookie()[0].split(";")[0],
      develop
    )
    if (!develop) {
      const page = await fetch(url + "/admin/")
      assert.equal(page.status, 200)
      assert.match(await page.text(), /<script/)
    }
    console.log(
      develop
        ? "develop and first admin setup passed"
        : "Built admin served and original account signed in"
    )
    return (await response.json()).data.user.id
  } finally {
    if (server.exitCode === null) server.kill("SIGTERM")
    await closed
  }
}

try {
  console.log("Node", process.version)
  run(root, "npm", "--version")
  bootstrap(root, "create", "demo")
  const config = "src/def9.config.ts"
  cli("add", "feedback")
  const firstBoard = read(config)
  cli("add", "feedback")
  assert.equal(read(config), firstBoard)
  const customized = read(config).replace(
    "fastify()",
    "fastify({ host: '127.0.0.1' })"
  )
  writeFileSync(join(app, config), customized)
  cli("init")
  assert.equal(read(config), customized)
  run(app, "npm", "run", "build")
  assert.ok(!existsSync(join(app, "node_modules/@def9/admin-kit")))
  assert.ok(!existsSync(join(app, "dist/admin-app")))
  cli("migrate")
  const owner = await verifyServer(true)
  for (const name of ["organizations", "admin"]) {
    cli("add", name)
    const first = read(config)
    cli("add", name)
    assert.equal(read(config), first)
  }
  assert.match(read(config), /host: '127.0.0.1'/)
  cli("check")
  const report = JSON.parse(cli("describe"))
  assert.deepEqual(
    report.modules.map((m) => m.id),
    ["auth", "feedback", "organizations", "admin"]
  )
  run(app, "npm", "run", "build")
  cli("migrate")
  assert.match(cli("migrate"), /No pending migrations/)
  assert.match(cli("migrate", "status"), /database matches its migrations/)
  assert.equal(await verifyServer(false), owner)
  const { packages } = JSON.parse(read("package-lock.json"))
  for (const [path, info] of Object.entries(packages)) {
    assert.ok(!info.link, path)
    if (!/^node_modules\/(def9|@def9\/[^/]+)$/.test(path)) continue
    const manifest = read(path + "/package.json")
    assert.doesNotMatch(manifest, /"(?:workspace|catalog):/)
    const pkg = JSON.parse(manifest)
    for (const entry of Object.values(pkg.exports ?? {})) {
      if (typeof entry !== "string") continue
      assert.ok(existsSync(join(app, path, entry)), entry)
      if (entry.endsWith(".js"))
        assert.ok(
          existsSync(join(app, path, entry.slice(0, -3) + ".d.ts")),
          entry
        )
    }
    console.log(pkg.name, info.version)
  }
  const existing = join(root, "existing")
  mkdirSync(existing)
  writeFileSync(
    join(existing, "package.json"),
    JSON.stringify({
      name: "existing",
      private: true,
      type: "module",
      scripts: { dev: "node custom.js" },
    })
  )
  bootstrap(existing, "init")
  assert.equal(
    JSON.parse(readFileSync(join(existing, "package.json"))).scripts.dev,
    "node custom.js"
  )
  run(existing, "npx", "--no", "def9", "add", "feedback")
  run(existing, "npm", "run", "build")
  // npm can retain the CLI's React through auth's optional peer.
  run(existing, "npm", "ci", "--omit=dev", "--omit=optional")
  for (const dep of ["react", "react-dom", "@def9/admin", "@def9/ui"])
    assert.ok(!existsSync(join(existing, "node_modules", dep)), dep)
  run(
    existing,
    "node",
    "--input-type=module",
    "-e",
    `import { createApp } from "def9/server"
    import config from "./dist/def9.config.js"
    const app = createApp(config)
    const url = await app.start()
    try {
      if ((await fetch(url + "/api/health")).status !== 200) throw Error("Unhealthy headless server")
    } finally { await app.close() }`
  )
  console.log(
    "Existing project kept its dev script. Headless server passed its health check without React."
  )
} finally {
  rmSync(root, { recursive: true, force: true })
}
