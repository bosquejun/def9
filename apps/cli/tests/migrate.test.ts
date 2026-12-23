import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))

test("migrate runs the app's own def9 against its compiled config", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "def9 migrate "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const run = (...args: string[]) =>
    exec(process.execPath, [cli, "migrate", ...args], { cwd: root })

  await assert.rejects(run(), { code: 1, stderr: /Run def9 build first/ })

  await mkdir(join(root, "dist"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "dist", "def9.config.js"),
    "export default { pending: JSON.parse(process.env.PENDING), fails: process.env.FAILS }"
  )
  // Stands in for @def9/core/server, which this package doesn't depend on.
  const def9 = join(root, "node_modules", "@def9", "core")
  await mkdir(def9, { recursive: true })
  await writeFile(
    join(def9, "package.json"),
    '{"name":"@def9/core","type":"module","exports":{"./server":"./server.js"}}'
  )
  await writeFile(
    join(def9, "server.js"),
    `export const createMigration = async (config, options) => ({
      path: "migrations/0001_" + options.name + ".ts",
      notes: [JSON.stringify(options)],
    })
    export const databaseDrift = async () => JSON.parse(process.env.DRIFT ?? "[]")
    export const pendingMigrations = async ({ pending }) => pending
    export async function applyPendingMigrations({ pending, fails }) {
      if (fails) throw new Error("Migration 0002_tags failed", { cause: new Error("no such table") })
      return pending
    }`
  )
  const pending = JSON.stringify([
    { source: "notes", name: "0001_init" },
    { source: "app", name: "0001_app" },
  ])
  const env = (value: string) => writeFile(join(root, ".env"), value)

  await env(`PENDING='${pending}'`)
  assert.match(
    (await run()).stdout,
    /Applied 2 migrations:\n {2}notes\/0001_init\n {2}app\/0001_app/
  )
  await assert.rejects(run("status"), {
    code: 1,
    stdout: /2 migrations pending:\n {2}notes\/0001_init/,
  })
  await env("PENDING='[]'")
  assert.match(
    (await run("status")).stdout,
    /No pending migrations\.\nThe database matches its migrations\./
  )
  await env(`PENDING='[]'\nDRIFT='["The table notes is missing"]'`)
  await assert.rejects(run("status"), {
    code: 1,
    stdout: /differs from its migrations:\n {2}- The table notes is missing/,
  })
  // Generating compiles the app first, so it sees the models as they are now.
  await mkdir(join(root, "src"))
  const build = (code: number) =>
    writeFile(
      join(root, "package.json"),
      JSON.stringify({
        type: "module",
        scripts: { "build:source": `node -e "process.exit(${code})"` },
      })
    )
  await build(0)
  const created = await run(
    "new",
    "add_status",
    "--rename",
    "ideas.a=b",
    "--drop",
    "ideas.c",
    "--drop",
    "ideas.d"
  )
  assert.match(created.stdout, /Wrote migrations\/0001_add_status\.ts/)
  assert.match(
    created.stdout,
    /"renames":\["ideas\.a=b"\],"drops":\["ideas\.c","ideas\.d"\]/
  )
  await build(7)
  await assert.rejects(run("new", "add_status"), { code: 7 })

  await env("PENDING='[]'\nFAILS=1")
  await assert.rejects(run(), {
    code: 1,
    stderr: /Migration 0002_tags failed\nno such table/,
  })
})
