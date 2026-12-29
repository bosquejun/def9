import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

import { askToStop, ownTerminal } from "./support/terminal.ts"

const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))

test(
  "develop generates the default entry, refreshes successful builds, and stops the server",
  { timeout: 60_000 },
  async (t) => {
    const cwd = await mkdtemp(join(tmpdir(), "def9 develop "))
    t.after(() => rm(cwd, { recursive: true, force: true }))
    await mkdir(join(cwd, "src"))
    const core = join(cwd, "node_modules", "@def9", "core")
    await mkdir(core, { recursive: true })
    await writeFile(
      join(core, "package.json"),
      JSON.stringify({ type: "module", exports: { "./server": "./server.js" } })
    )
    await writeFile(
      join(core, "server.js"),
      `
      export function createApp(config) {
        return {
          async run() {
            const stop = () => config.close().then(() => process.exit())
            process.once("SIGINT", stop)
            process.once("SIGTERM", stop)
            await config.start()
          },
        }
      }
    `
    )
    await writeFile(
      join(cwd, "package.json"),
      JSON.stringify({
        type: "module",
        scripts: {
          build: "node -e 'process.exit(1)'",
          "build:source": "node compile.mjs",
        },
      })
    )
    await writeFile(
      join(cwd, "compile.mjs"),
      `
    import { mkdir, readFile, writeFile } from "node:fs/promises"
    const source = await readFile("src/def9.config.ts", "utf8")
    if (source === "invalid") process.exit(1)
    await mkdir("dist", { recursive: true })
    await writeFile("dist/def9.config.js", source)
  `
    )
    const source = join(cwd, "src", "def9.config.ts")
    const writeVersion = (version: string) =>
      writeFile(
        source,
        `
    let keepAlive
    export default {
      async start() {
        console.log("ready ${version}")
        keepAlive = setInterval(() => {}, 1000)
      },
      async close() {
        console.log("closed ${version}")
        clearInterval(keepAlive)
      },
    }
  `
      )
    await writeVersion("first")

    const processUnderTest = spawn(process.execPath, [cli, "develop"], {
      cwd,
      ...ownTerminal,
    })
    const closed = once(processUnderTest, "close")
    let output = ""
    for (const stream of [processUnderTest.stdout, processUnderTest.stderr]) {
      stream.setEncoding("utf8")
      stream.on("data", (text: string) => {
        output += text
      })
    }
    t.after(async () => {
      if (
        processUnderTest.exitCode === null &&
        processUnderTest.signalCode === null
      ) {
        await askToStop(processUnderTest)
        await closed
      }
    })

    async function waitFor(message: string) {
      const deadline = Date.now() + 15_000
      while (!output.includes(message)) {
        if (Date.now() >= deadline || processUnderTest.exitCode !== null) {
          assert.fail(`Missing "${message}" in CLI output:\n${output}`)
        }
        await delay(25)
      }
    }

    await waitFor("ready first")
    await writeFile(source, "invalid")
    await waitFor("Def9 build failed")
    assert.doesNotMatch(output, /closed first/)
    await writeVersion("second")
    await waitFor("ready second")
    assert.ok(output.indexOf("closed first") < output.indexOf("ready second"))
    assert.match(output, /closed first/)
    await askToStop(processUnderTest)
    // npm passes a signal on again, sometimes late. Windows has no signals.
    const again = setInterval(() => {
      if (process.platform !== "win32") processUnderTest.kill("SIGTERM")
    }, 1)
    t.after(() => clearInterval(again))
    assert.deepEqual(await closed, [0, null])
    assert.match(output, /closed second/)
  }
)
