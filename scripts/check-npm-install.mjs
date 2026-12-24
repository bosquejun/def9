// Follow the site's install guide and tutorial with npm, outside this checkout.
// Def9 packages come from local-registry.mjs, or from the local registry URL
// passed as an argument. No workspace imports or links.
import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import {
  endTree,
  ownTerminal,
  pressCtrlC,
} from "../apps/cli/tests/support/terminal.ts"
import { checkAgentDocs } from "./check-agent-docs.mjs"
import { writeWaitlist } from "./check-waitlist.mjs"
import { pageCommands, pageRequests } from "./docs-pages.mjs"
import { feedback, pack, registerFeedback } from "./packages.mjs"
import { eventually, readerEnv, request, typed, windows } from "./reader.mjs"

const { version } = JSON.parse(
  readFileSync(new URL("../apps/cli/package.json", import.meta.url))
)
// A pretend breaking release, which the registry serves to test an upgrade.
const [major, minor] = version.split(".")
const nextVersion = `${major}.${Number(minor) + 1}.0`
let registryProcess
async function startRegistry() {
  registryProcess = spawn(process.execPath, [
    fileURLToPath(new URL("./local-registry.mjs", import.meta.url)),
    "0",
    nextVersion,
  ])
  registryProcess.stderr.pipe(process.stderr)
  for await (const chunk of registryProcess.stdout) {
    const url = /http:\/\/127\.0\.0\.1:\d+\//.exec(chunk)?.[0]
    if (url) return url
  }
  throw new Error("The local registry didn't start. Run bun run build first.")
}
const registry = new URL(process.argv[2] ?? (await startRegistry()))
assert.equal(registry.hostname, "127.0.0.1", "Use a local test registry")
// Third-party downloads are kept between runs. npm checks each one's integrity.
const cache = fileURLToPath(
  new URL("../node_modules/.cache/def9-npm/", import.meta.url)
)
// npx reuses an installed CLI of the same version, which would be an old build.
rmSync(join(cache, "_npx"), { recursive: true, force: true })
// People's folders can have spaces. Windows shortens some names in its own.
const root = realpathSync.native(mkdtempSync(join(tmpdir(), "def9 npm ")))
const app = join(root, "my-app")
const config = "src/def9.config.ts"
const release = join(root, "release")
// Other packages keep npm's address, so the cache above knows them next time.
writeFileSync(join(root, ".npmrc"), `@def9:registry=${registry.href}\n`)
const env = readerEnv(root, {
  npm_config_cache: cache,
  npm_config_audit: "false",
  npm_config_fund: "false",
  npm_config_update_notifier: "false",
  DEF9_AUTH_SETUP_TOKEN: randomUUID(),
  DEF9_PORT: "0",
})
const read = (path) => readFileSync(join(app, path), "utf8")
// What has run, spelled as the site spells it.
const ran = new Set()
async function run(cwd, cmd, ...args) {
  ran.add(
    [cmd, ...args.filter((arg) => !["--no", "--yes"].includes(arg))]
      .join(" ")
      .replace("@def9/cli@" + version, "@def9/cli")
  )
  console.log("$", cmd, ...args)
  const started = performance.now()
  const running = promisify(execFile)(...typed(cmd, args), {
    cwd,
    env,
    encoding: "utf8",
    timeout: 300000,
    maxBuffer: 16 * 1024 * 1024,
  })
  running.child.stdin.end()
  running.child.stderr.pipe(process.stderr, { end: false })
  const { stdout: output, stderr } = await running
  assert.doesNotMatch(stderr, /DeprecationWarning/)
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  console.log(`${cmd} ${args.slice(0, 4).join(" ")} took ${seconds}s`)
  if (!args.includes("describe"))
    process.stdout.write(output.replaceAll(root, "<temp>"))
  return output
}
const cli = (...args) => run(app, "npx", "--no", "def9", ...args)
const bootstrap = (cwd, ...args) =>
  run(cwd, "npx", "--yes", "@def9/cli@" + version, ...args)

const account = { email: "you@example.com", password: randomUUID() }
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

/** Sends a page's requests as a reader would. */
function followPage(page, url, lang) {
  const values = {
    "http://127.0.0.1:39490": url,
    YOUR_SETUP_TOKEN: env.DEF9_AUTH_SETUP_TOKEN,
    YOUR_PASSWORD: account.password,
  }
  return pageRequests(page, values, lang).map((code) =>
    request(code, lang, { cwd: app, env })
  )
}

function followInstall(url) {
  const lang = windows ? "powershell" : "bash"
  const [health, setup, ...others] = followPage("install", url, lang)
  assert.ok(health.data)
  assert.equal(setup.data.user.email, account.email)
  assert.deepEqual(others, [], "The guide has a request this check ignores")
  console.log("The install guide's requests passed")
}

async function followTutorial(url) {
  const [joined, invalid, signedIn, list] = followPage("waitlist", url, "bash")
  assert.deepEqual(joined, {
    data: { success: true },
    error: null,
    meta: null,
  })
  assert.match(JSON.stringify(invalid.error), /Enter a valid email address/)
  assert.ok(signedIn.data)
  assert.deepEqual(
    list.data.map((entry) => entry.email),
    ["reader@example.com"]
  )
  const script = join(app, "dist/join.js")
  writeFileSync(
    script,
    readFileSync(script, "utf8").replace("http://127.0.0.1:39490", url)
  )
  assert.match(await run(app, "node", "dist/join.js"), /\{ success: true \}/)
  console.log("The tutorial's requests and client passed")
}

/** Installs modules while the app runs, as the install guide does. */
async function addModules() {
  for (const name of ["organizations", "billing", "plan-limits", "admin"]) {
    await cli("add", name)
    const first = read(config)
    await cli("add", name)
    assert.equal(read(config), first)
  }
}

/** Opens the admin with its script, which has another address in development. */
async function openAdmin(url) {
  const page = await fetch(url + "/admin/")
  const [, src] = /<script [^>]*src="([^"]*\.js[^"]*)"/.exec(await page.text())
  const script = await fetch(new URL(src, page.url))
  assert.equal(script.status, 200)
  assert.match(script.headers.get("content-type"), /javascript/)
  return url
}

async function verifyServer(develop) {
  const server = spawn(
    ...(develop
      ? typed("npm", ["run", "dev"])
      : [process.execPath, ["dist/server.js"]]),
    {
      cwd: develop ? app : release,
      env: { ...env, DEF9_SQLITE_PATH: join(app, ".data/app.sqlite") },
      ...ownTerminal,
    }
  )
  // Its output only closes once everything it started has ended.
  const closed = once(server, "close")
  let log = ""
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => {
      log += chunk
    })
  async function listening() {
    const deadline = Date.now() + 90000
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
    if (develop) {
      followInstall(url)
      await followTutorial(url)
    }
    const response = await fetch(url + "/api/v1/auth/sign-in", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(account),
      signal: AbortSignal.timeout(5000),
    })
    assert.equal(response.status, 200)
    const { id } = (await response.json()).data.user
    await verifyBoard(
      url,
      response.headers.getSetCookie()[0].split(";")[0],
      develop
    )
    if (develop) {
      await addModules()
      // The app restarts for each change, with another address every time.
      const latest = () => log.split("API listening at ").at(-1).split(/\s/)[0]
      url = await eventually(() => openAdmin(latest()), 90)
    } else await openAdmin(url)
    console.log(
      develop
        ? "develop and first admin setup passed"
        : "Built admin served and original account signed in"
    )
    await pressCtrlC(server)
    const timeout = delay(20000, ["still running"], { ref: false })
    const [code, signal] = await Promise.race([closed, timeout])
    // PowerShell and npm have codes of their own for a command that's stopped.
    if (develop && windows) assert.notEqual(code, "still running", log)
    // Ubuntu's sh ends with Ctrl+C's signal once the app has closed. npm copies it.
    else if (develop && process.platform === "linux" && signal)
      assert.equal(signal, "SIGINT", log)
    else assert.equal(code ?? signal, 0, log)
    await assert.rejects(fetch(url), "Something still answers after Ctrl+C")
    console.log("Ctrl+C stopped everything it started")
    return id
  } finally {
    await endTree(server)
  }
}

async function checkNewApp() {
  await bootstrap(root, "create", "my-app")
  checkAgentDocs(app)
  const { scripts } = JSON.parse(read("package.json"))
  assert.equal(scripts.dev, "def9 develop")
  assert.match(scripts.start, /node .*dist\/server\.js/)
  writeWaitlist(app)
  await run(app, "npm", "install", "@def9/client")
  await cli("check")
  await run(app, "npm", "install", await pack(feedback, root))
  registerFeedback(join(app, config))
  const firstBoard = read(config)
  assert.match(await cli("upgrade"), /already at/)
  await cli("add", "auth")
  assert.equal(read(config), firstBoard)
  const customized = read(config).replace(
    "fastify()",
    "fastify({ host: '127.0.0.1' })"
  )
  writeFileSync(join(app, config), customized)
  await cli("init")
  assert.equal(read(config), customized)
  await run(app, "npm", "run", "build")
  assert.ok(!existsSync(join(app, "node_modules/@def9/admin-kit")))
  assert.ok(!existsSync(join(app, "dist/admin-app")))
  await cli("migrate")
  const owner = await verifyServer(true)
  // What verifyServer started. The script runs the same command as npx.
  ran.add("npm run dev").add("npx def9 develop")
  assert.match(read(config), /host: '127.0.0.1'/)
  // The packages that the client and admin guides ask for.
  const screens =
    "@def9/admin-kit @def9/ui @hugeicons/core-free-icons @hugeicons/react @tanstack/react-query react"
  await run(app, "npm", "install", "@tanstack/react-query")
  const drawn = "@def9/ui @hugeicons/core-free-icons @hugeicons/react"
  await run(app, "npm", "install", ...drawn.split(" "))
  await run(app, "npm", "install", ...screens.split(" "))
  // `check:postgres` follows the rest of the Postgres page.
  await run(app, "npm", "install", "@def9/postgres")
  for (const action of ["add", "diff", "update"])
    await cli("ui", action, "resource-table")
  assert.ok(
    read("src/components/def9/blocks/resource-table.tsx").includes(
      "ResourceTable"
    )
  )
  for (const template of ["resources", "users", "settings"])
    await cli("ui", "add", template)
  const tsconfig = JSON.parse(read("tsconfig.json"))
  tsconfig.compilerOptions.jsx = "react-jsx"
  tsconfig.compilerOptions.lib = ["ES2022", "DOM", "DOM.Iterable"]
  writeFileSync(join(app, "tsconfig.json"), JSON.stringify(tsconfig))
  await run(app, "npm", "install", "-D", "@types/react")
  await cli("check")
  const report = JSON.parse(await cli("describe"))
  assert.equal(
    report.modules.map((m) => m.id).join(" "),
    "auth waitlist feedback organizations billing plan-limits admin"
  )
  // The deploy guide's release, as a folder with production packages only. It
  // installs while the app is built and checked.
  mkdirSync(release)
  for (const file of ["package.json", "package-lock.json"])
    cpSync(join(app, file), join(release, file))
  const installed = run(release, "npm", "ci", "--omit=dev")
  // Reported by the await below. This keeps an earlier failure from hiding it.
  installed.catch(() => {})
  await run(app, "npm", "run", "build")
  // Every module here brings its own migrations.
  for (const name of ["add_priority", "add_flags"])
    assert.match(await cli("migrate", "new", name), /No changes to write/)
  await cli("migrate")
  assert.match(await cli("migrate"), /No pending migrations/)
  assert.match(
    await cli("migrate", "status"),
    /database matches its migrations/
  )
  const { packages } = JSON.parse(read("package-lock.json"))
  for (const [path, info] of Object.entries(packages)) {
    assert.ok(!info.link, path)
    // A second copy wouldn't recognize the first one's errors and models.
    assert.doesNotMatch(path, /node_modules\/.*node_modules\/(def9|@def9\/)/)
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
  await installed
  cpSync(join(app, "dist"), join(release, "dist"), { recursive: true })
  assert.ok(!existsSync(join(release, "node_modules/@def9/cli")))
  assert.equal(await verifyServer(false), owner)
}

async function checkExistingProject() {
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
  const agents = join(existing, "AGENTS.md")
  writeFileSync(agents, "My own rules.\n")
  const claude = join(existing, "CLAUDE.md")
  writeFileSync(claude, "Mine.")
  assert.match(await bootstrap(existing, "init"), /Add the line @AGENTS\.md/)
  checkAgentDocs(existing)
  const guide = readFileSync(agents, "utf8")
  assert.ok(guide.startsWith("My own rules.\n"))
  assert.equal(
    JSON.parse(readFileSync(join(existing, "package.json"))).scripts.dev,
    "node custom.js"
  )
  await run(existing, "npx", "--no", "def9", "add", "organizations")
  // Another registry, given as an argument, has only the current version.
  if (registryProcess) {
    writeFileSync(agents, guide.replace("## Def9", "## Old text"))
    await run(existing, "npx", "--no", "def9", "upgrade", "next")
    assert.equal(readFileSync(agents, "utf8"), guide)
    checkAgentDocs(existing)
    assert.equal(readFileSync(claude, "utf8"), "Mine.")
    for (const name of ["@def9/core", "@def9/auth", "@def9/cli", "@def9/http"])
      assert.equal(
        JSON.parse(
          readFileSync(join(existing, "node_modules", name, "package.json"))
        ).version,
        nextVersion
      )
  }
  await run(existing, "npm", "ci")
  await run(existing, "npm", "run", "build")
  // npm can retain the CLI's React through auth's optional peer.
  await run(existing, "npm", "ci", "--omit=dev", "--omit=optional")
  for (const dep of ["react", "react-dom", "@def9/admin", "@def9/ui"])
    assert.ok(!existsSync(join(existing, "node_modules", dep)), dep)
  writeFileSync(
    join(existing, "headless.js"),
    `import { createApp } from "@def9/core/server"
    import config from "./dist/def9.config.js"
    const app = createApp(config)
    const url = await app.start()
    try {
      if ((await fetch(url + "/api/health")).status !== 200) throw Error("Unhealthy headless server")
    } finally { await app.close() }`
  )
  await run(existing, "node", "headless.js")
  console.log(
    "Existing project kept its dev script. Headless server passed its health check without React."
  )
}

try {
  console.log("Node", process.version)
  await run(root, "npm", "--version")
  // Separate projects, so they can run at the same time.
  const results = await Promise.allSettled([
    checkNewApp(),
    checkExistingProject(),
  ])
  for (const { status, reason } of results)
    if (status === "rejected") throw reason
  const untested = [...pageCommands()].filter((command) => !ran.has(command))
  assert.deepEqual(untested, [], "The site shows commands this check never ran")
  console.log("Every npm and npx command on the site ran.")
} finally {
  registryProcess?.kill()
  // Windows refuses while a process that should have ended has a file open.
  rmSync(root, { recursive: true, force: true, maxRetries: 10 })
}
