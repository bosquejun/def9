import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { askToStop, ownTerminal } from "./support/terminal.ts"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))

/** An app whose `@def9/core` is a stand-in that reports what the CLI asks of it. */
async function createProject(t: TestContext, config: string) {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), "def9 admin cli ")))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  const write = async (path: string, text: string) => {
    await mkdir(join(cwd, path, ".."), { recursive: true })
    await writeFile(join(cwd, path), text)
  }
  await write(
    "package.json",
    JSON.stringify({
      type: "module",
      scripts: { "build:source": "node compile.mjs" },
    })
  )
  await write(
    "compile.mjs",
    `import { cpSync } from "node:fs"
cpSync("src/def9.config.ts", "dist/def9.config.js")`
  )
  await write("src/def9.config.ts", config)
  await write("src/notes/admin/index.ts", "")
  await write(
    "node_modules/@def9/core/package.json",
    '{"type":"module","exports":{"./server":"./server.js"}}'
  )
  await write(
    "node_modules/@def9/core/server.js",
    `
export async function findMissingHandlers() { return [] }
export async function buildAdmin(config) {
  if (config.broken) throw new Error("no admin", { cause: new Error("the reason") })
  if (config.disabled) return undefined
  console.log("building=" + process.env.DEF9_CLI_BUILDING)
  return "/admin"
}
export async function developAdmin(config, { port, apiUrl }) {
  const alive = setInterval(() => {}, 1000)
  return { url: "http://localhost:" + port + "/admin api=" + apiUrl, close: async () => clearInterval(alive) }
}
export function createApp() {
  return {
    async run() {
      process.once("SIGINT", () => process.exit())
      process.once("SIGTERM", () => process.exit())
      console.log("app started, dev=" + process.env.DEF9_ADMIN_DEV_URL)
      setInterval(() => {}, 1000)
      process.send({
        type: "def9:admin",
        address: "http://127.0.0.1:4000",
        path: "/admin",
        entries: [{ id: "notes", file: process.cwd() + "/src/notes/admin/index.ts" }],
      })
    },
  }
}`
  )
  return { cwd, write }
}

const withAdmin = "export default { modules: [{ module: { adminApp() {} } }] }"

test("build bundles the admin only when a module provides one", async (t) => {
  const { cwd, write } = await createProject(t, withAdmin)
  const build = () => exec(process.execPath, [cli, "build"], { cwd })
  const { stdout } = await build()
  assert.match(stdout, /building=1\nBuilt the admin for \/admin/)

  await write("src/def9.config.ts", "export default { modules: [{}] }")
  assert.doesNotMatch((await build()).stdout, /admin/)

  // The core returns no path for an admin that is turned off.
  await write("src/def9.config.ts", withAdmin.replace("{ ", "{ disabled: 1, "))
  assert.doesNotMatch((await build()).stdout, /admin/)

  await write("src/def9.config.ts", withAdmin.replace("{ ", "{ broken: 1, "))
  await assert.rejects(build(), { code: 1, stderr: /no admin\nthe reason/ })
})

test(
  "develop serves the admin across restarts, and leaves its files to it",
  { timeout: 60_000 },
  async (t) => {
    const { cwd, write } = await createProject(t, withAdmin)
    const develop = spawn(process.execPath, [cli, "develop"], {
      cwd,
      ...ownTerminal,
    })
    const closed = once(develop, "close")
    let output = ""
    for (const stream of [develop.stdout, develop.stderr]) {
      stream.setEncoding("utf8").on("data", (text: string) => {
        output += text
      })
    }
    const stop = async () => {
      if (develop.exitCode === null) await askToStop(develop)
      await closed
    }
    t.after(stop)
    const count = (text: string) => output.split(text).length - 1
    async function waitFor(text: string, times = 1) {
      const deadline = Date.now() + 15_000
      while (count(text) < times) {
        if (Date.now() > deadline) assert.fail(`Missing "${text}":\n${output}`)
        await delay(25)
      }
    }

    await waitFor("Admin with hot reload at")
    const [, port] = /dev=http:\/\/localhost:(\d+)/.exec(output) ?? []
    assert.ok(
      output.includes(`localhost:${port}/admin api=http://127.0.0.1:4000`)
    )

    // The dev server reloads admin files, so the app keeps running.
    await write("src/notes/admin/page.tsx", "edited")
    await delay(1000)
    assert.equal(count("app started"), 1)

    await write("src/notes/service.ts", "edited")
    await waitFor("app started", 2)
    await delay(500)
    assert.equal(count("Admin with hot reload at"), 1)
    // Windows can't delete the folder while a command runs in it.
    await stop()
  }
)
