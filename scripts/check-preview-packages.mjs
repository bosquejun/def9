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
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { exerciseWaitlist, writeWaitlist } from "./check-waitlist.mjs"

const root = fileURLToPath(new URL("../", import.meta.url))
const paths = [
  "apps/cli",
  "packages/def9",
  "packages/http",
  "packages/client",
  "packages/frameworks/fastify",
  "packages/databases/sqlite",
  "packages/modules/auth",
  "packages/modules/feedback",
  "packages/modules/organizations",
  "packages/modules/admin",
  "packages/ui",
  "packages/admin-kit",
]
const sandbox = mkdtempSync(join(tmpdir(), "def9-package-check-"))
const modules = join(sandbox, "node_modules")
const packages = paths.map((folder) => {
  const cwd = resolve(root, folder)
  const manifest = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"))
  return { cwd, manifest }
})
const names = new Set(packages.map((p) => p.manifest.name))
const env = {
  ...process.env,
  DEF9_CLI_NO_BANNER: "1",
  npm_config_offline: "true",
  npm_config_user_agent: "npm",
  DEF9_SQLITE_PATH: join(sandbox, "check.sqlite"),
}
const run = (cmd, args, cwd = sandbox) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env,
    stdio: ["ignore", "pipe", "inherit"],
  })

function pack({ cwd, manifest: { name, version } }) {
  run("bun", ["pm", "pack", "--ignore-scripts", "--destination", sandbox], cwd)
  const file = name.replace("@", "").replace("/", "-") + "-" + version + ".tgz"
  const target = join(modules, name)
  mkdirSync(target, { recursive: true })
  run("tar", [
    "-xzf",
    join(sandbox, file),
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
  for (const pkg of packages) pack(pkg)
  link("@types/node", join(root, "apps/cli/node_modules/@types/node"))
  mkdirSync(join(modules, ".bin"), { recursive: true })
  symlinkSync("../typescript/bin/tsc", join(modules, ".bin/tsc"))
  const cli = join(modules, "@def9/cli/bin/def9.mjs")
  const command = (...args) => run(process.execPath, [cli, ...args])
  // Simulate the dependency declaration phase only. init and add must detect
  // installed dependencies and leave them alone.
  const dependencies = Object.fromEntries(
    [...names, "typescript", "@types/node", "fastify", "zod"].map((name) => [
      name,
      "*",
    ])
  )
  writeFileSync(
    join(sandbox, "package.json"),
    JSON.stringify({
      name: "preview",
      type: "module",
      private: true,
      dependencies,
    })
  )
  command("init")
  command("add", "feedback")
  command("add", "organizations")
  command("add", "admin")
  command("add", "admin")
  writeWaitlist(sandbox)
  command("check")
  const report = JSON.parse(command("describe"))
  assert.deepEqual(
    report.modules.map((m) => m.id),
    ["waitlist", "auth", "feedback", "organizations", "admin"]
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
    "Packed Def9 modules passed init, add, check, describe, build, migrations and the waitlist tutorial."
  )
} finally {
  rmSync(sandbox, { recursive: true, force: true })
}
