// Exercise the published file layout offline. Def9 packages come from tarballs.
// Third-party packages use the frozen workspace install, so this is not a
// registry resolution test. No network, local server or publish step is needed.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { followAdminPanel } from "./check-admin-panel.mjs"
import { checkAgentDocs } from "./check-agent-docs.mjs"
import { followBilling } from "./check-billing-pages.mjs"
import { followFrontend } from "./check-frontend.mjs"
import { followSignIn } from "./check-sign-in-pages.mjs"
import { useTasksAdmin } from "./check-tasks-admin.mjs"
import { followConcepts } from "./check-tasks.mjs"
import { followTeams } from "./check-teams.mjs"
import { exerciseWaitlist, writeWaitlist } from "./check-waitlist.mjs"
import { feedback, pack, packages, registerFeedback } from "./packages.mjs"

const root = fileURLToPath(new URL("../", import.meta.url))
const sandbox = mkdtempSync(join(tmpdir(), "def9-package-check-"))
const modules = join(sandbox, "node_modules")
const names = new Set(packages.map((p) => p.manifest.name))
const env = {
  ...process.env,
  DEF9_CLI_NO_BANNER: "1",
  DEF9_TELEMETRY_DISABLED: "true",
  npm_config_offline: "true",
  npm_config_user_agent: "npm",
  DEF9_SQLITE_PATH: join(sandbox, "check.sqlite"),
}
const run = (cmd, args, cwd = sandbox, more) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...env, ...more },
    // A failure's message has what the command wrote to stderr.
    stdio: ["ignore", "pipe", "pipe"],
  })

async function unpack(pkg) {
  const { cwd, manifest } = pkg
  const { name } = manifest
  const target = join(modules, name)
  mkdirSync(target, { recursive: true })
  run("tar", [
    "-xzf",
    await pack(pkg, sandbox),
    "--strip-components=1",
    "-C",
    target,
  ])
  const json = readFileSync(join(target, "package.json"), "utf8")
  assert.doesNotMatch(json, /"(?:workspace|catalog):/, name)
  const { dependencies, peerDependencies, bin, exports } = JSON.parse(json)
  for (const entry of Object.values({ ...exports, ...bin })) {
    if (typeof entry === "string" && !entry.includes("*"))
      assert.ok(existsSync(join(target, entry)), name + " missing " + entry)
  }
  for (const dep of Object.keys({ ...dependencies, ...peerDependencies })) {
    if (names.has(dep)) continue
    const src = join(cwd, "node_modules", dep)
    if (!existsSync(src)) continue
    link(dep, src)
  }
}

function link(name, source) {
  const dest = join(modules, name)
  if (existsSync(dest)) return
  mkdirSync(dirname(dest), { recursive: true })
  symlinkSync(realpathSync(source), dest, "dir")
}

try {
  for (const pkg of [...packages, feedback]) await unpack(pkg)
  link(
    "@types/react",
    join(root, "packages/admin-kit/node_modules/@types/react")
  )
  link("@types/node", join(root, "apps/cli/node_modules/@types/node"))
  mkdirSync(join(modules, ".bin"), { recursive: true })
  symlinkSync("../typescript/bin/tsc", join(modules, ".bin/tsc"))
  const cli = join(modules, "@def9/cli/bin/def9.mjs")
  const { officialPackages } = await import(
    pathToFileURL(join(modules, "@def9/cli/dist/versions.js")).href
  )
  assert.deepEqual([...officialPackages].sort(), [...names].sort())
  for (const name of names)
    assert.ok(existsSync(join(modules, name, "README.md")), `${name} README`)
  const command = (...args) => run(process.execPath, [cli, ...args])
  // Simulate the dependency declaration phase only. init and add must detect
  // installed dependencies and leave them alone.
  const dependencies = Object.fromEntries(
    [...names, "typescript", "@types/node", "fastify", "zod"].map((name) => [
      name,
      "*",
    ])
  )
  const manifest = {
    name: "preview",
    type: "module",
    private: true,
    dependencies,
  }
  writeFileSync(join(sandbox, "package.json"), JSON.stringify(manifest))
  command("init")
  checkAgentDocs(sandbox)
  const tasks = join(sandbox, "tasks")
  const inTasks = (...args) =>
    run(process.execPath, args, tasks, { DEF9_SQLITE_PATH: "tasks.sqlite" })
  followConcepts(
    tasks,
    JSON.parse(readFileSync(join(sandbox, "tsconfig.json"), "utf8")),
    { command: (...args) => inTasks(cli, ...args), node: inTasks }
  )
  await useTasksAdmin(tasks, (...args) => inTasks(cli, ...args))
  const teams = join(sandbox, "teams")
  const inTeams = (...args) =>
    run(process.execPath, args, teams, { DEF9_SQLITE_PATH: "teams.sqlite" })
  followTeams(teams, manifest, {
    command: (...args) => inTeams(cli, ...args),
    node: inTeams,
  })
  const panel = join(sandbox, "admin-panel")
  const inPanel = (...args) =>
    run(process.execPath, args, panel, { DEF9_SQLITE_PATH: "panel.sqlite" })
  followAdminPanel(panel, manifest, {
    command: (...args) => inPanel(cli, ...args),
    node: inPanel,
  })
  const plans = join(sandbox, "plans")
  followBilling(plans, manifest, (...args) =>
    run(process.execPath, [cli, ...args], plans, {
      DEF9_SQLITE_PATH: "plans.sqlite",
    })
  )
  const signIn = join(sandbox, "sign-in")
  const inSignIn = (...args) =>
    run(process.execPath, args, signIn, { DEF9_SQLITE_PATH: "sign-in.sqlite" })
  followSignIn(signIn, manifest, {
    command: (...args) => inSignIn(cli, ...args),
    node: inSignIn,
  })
  const frontend = join(sandbox, "frontend")
  const inFrontend = (...args) =>
    run(process.execPath, args, frontend, {
      DEF9_SQLITE_PATH: "frontend.sqlite",
    })
  followFrontend(frontend, manifest, {
    command: (...args) => inFrontend(cli, ...args),
    node: inFrontend,
  })
  writeWaitlist(sandbox)
  registerFeedback(join(sandbox, "src/def9.config.ts"))
  command("add", "organizations")
  command("add", "billing")
  command("add", "plan-limits")
  command("add", "admin")
  command("add", "admin")
  command("check")
  const report = JSON.parse(command("describe"))
  assert.deepEqual(
    report.modules.map((m) => m.id),
    [
      "auth",
      "waitlist",
      "feedback",
      "organizations",
      "billing",
      "plan-limits",
      "admin",
    ]
  )
  assert.ok(!existsSync(env.DEF9_SQLITE_PATH), "Inspection opened the database")
  command("build")
  assert.ok(existsSync(join(sandbox, "dist/server.js")))
  command("migrate")
  assert.ok(existsSync(env.DEF9_SQLITE_PATH))
  command("migrate", "status")
  run(process.execPath, [
    "--input-type=module",
    "--eval",
    `await (${exerciseWaitlist.toString()})()`,
  ])
  console.log(
    "Packed Def9 modules passed init, the bundled docs, add, check, describe, build, migrations, the waitlist, multi-tenant and admin panel tutorials, the billing and sign-in pages, and the task list from the Concepts and Guides pages."
  )
} finally {
  rmSync(sandbox, { recursive: true, force: true })
}
