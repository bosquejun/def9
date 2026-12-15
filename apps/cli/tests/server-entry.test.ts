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
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      type: "module",
      scripts: {
        build: "node -e 'process.exit(99)'",
        "build:source": "node compile.mjs",
      },
    })
  )
  await writeFile(
    join(root, "compile.mjs"),
    `
    import { existsSync, readFileSync, writeFileSync } from "node:fs"
    if (existsSync("src/def9.config.ts")) {
      const source = readFileSync("src/def9.config.ts", "utf8")
      if (source === "invalid") process.exit(7)
      writeFileSync("dist/def9.config.js", source)
    }
  `
  )
  const source = join(root, "src", "server.ts")
  const config = join(root, "src", "def9.config.ts")
  const output = join(root, "dist", "server.js")
  const generate = () => exec(process.execPath, [cli, "build"], { cwd: root })

  await writeFile(config, "invalid")
  await assert.rejects(generate(), { code: 7 })
  await assert.rejects(readFile(output), { code: "ENOENT" })
  await rm(config)
  await assert.rejects(generate(), {
    code: 1,
    stderr: /Compile src\/def9.config.ts/,
  })
  await writeFile(config, "export default {}\n")
  await generate()
  const generated = await readFile(output, "utf8")
  assert.match(generated, /createApp\(config\)/)
  await assert.rejects(readFile(source), { code: "ENOENT" })

  const custom = 'console.log("Custom server")\n'
  await writeFile(source, custom)
  await assert.rejects(generate(), {
    code: 1,
    stderr: /custom src\/server.ts must compile/,
  })
  await rm(output)
  await assert.rejects(generate(), {
    code: 1,
    stderr: /custom src\/server.ts must compile/,
  })
  await writeFile(output, custom)
  await generate()
  assert.equal(await readFile(output, "utf8"), custom)

  await rm(source)
  await generate()
  assert.equal(await readFile(output, "utf8"), generated)
})
