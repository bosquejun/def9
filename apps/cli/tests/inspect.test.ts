import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))

test("inspection compiles current contracts, isolates JSON and never starts the app", async (t) => {
  const cwd = await mkdtemp(join(import.meta.dirname, "inspect-"))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  await mkdir(join(cwd, "src"))
  await writeFile(
    join(cwd, "package.json"),
    JSON.stringify({
      type: "module",
      scripts: { "build:source": "node build.js" },
    })
  )
  await writeFile(
    join(cwd, "build.js"),
    `
    import {mkdirSync,copyFileSync} from "node:fs"
    mkdirSync("dist",{recursive:true})
    copyFileSync("src/def9.config.js","dist/def9.config.js")
    console.log("compiled")
  `
  )
  const source = join(cwd, "src/def9.config.js")
  await writeFile(
    source,
    `
    import {defineConfig} from "@def9/core"
    import auth from "@def9/auth"
    console.log("loading app")
    export default defineConfig({
      modules:[auth()],
      setup(){throw new Error("must not run setup")}
    })
  `
  )
  const run = (command: string) =>
    exec(process.execPath, [cli, command], { cwd })
  const { stdout, stderr } = await run("describe")
  assert.match(stderr, /loading app/)
  const report = JSON.parse(stdout)
  assert.equal(report.version, 1)
  assert.equal(report.modules[0].id, "auth")
  assert.equal("options" in report.modules[0], false)
  assert.ok(
    report.modules[0].operations.some(
      (op: { name: string }) => op.name === "signIn"
    )
  )
  assert.match((await run("check")).stdout, /Configuration valid/)
  await writeFile(source, 'export default {modules: "invalid"}')
  for (const command of ["check", "describe"]) {
    await assert.rejects(run(command), { code: 1, stdout: "" })
  }
})
