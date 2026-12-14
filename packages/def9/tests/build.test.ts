import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))

test("the build generates a server only when the app has no custom source", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "def9 build "))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "src"))
  await mkdir(join(root, "dist"))
  await writeFile(join(root, "dist", "def9.config.js"), "export default {}\n")
  const source = join(root, "src", "server.ts")
  const output = join(root, "dist", "server.js")
  const generate = () =>
    exec(process.execPath, [cli, "generate-server"], { cwd: root })

  await generate()
  const generated = await readFile(output, "utf8")
  assert.match(generated, /createApp\(config\)/)
  await assert.rejects(readFile(source), { code: "ENOENT" })

  const custom = 'console.log("Custom server")\n'
  await writeFile(source, custom)
  await writeFile(output, custom)
  await generate()
  assert.equal(await readFile(output, "utf8"), custom)

  await rm(source)
  await generate()
  assert.equal(await readFile(output, "utf8"), generated)
})
