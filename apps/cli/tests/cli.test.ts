import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { promisify, stripVTControlCharacters } from "node:util"

import { bannerRows, sweepFrames } from "../src/banner.ts"

const exec = promisify(execFile)
const cli = fileURLToPath(new URL("../bin/def9.mjs", import.meta.url))
const cliModule = new URL("../dist/cli.js", import.meta.url).href

const terminalOutput = (
  columns: number,
  argv: string[],
  env?: NodeJS.ProcessEnv
) =>
  exec(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `
      process.stdout.isTTY = true
      process.stdout.columns = ${columns}
      process.stdout.hasColors = () => true
      const { run } = await import(${JSON.stringify(cliModule)})
      await run(${JSON.stringify(argv)}, "0.0.1")`,
    ],
    {
      env: {
        ...process.env,
        CI: undefined,
        TERM: "xterm-256color",
        DEF9_CLI_NO_BANNER: undefined,
        NO_COLOR: "1",
        ...env,
      },
    }
  )

test("prints the block logo once and keeps the mark visible in narrow terminals", async () => {
  const help = await terminalOutput(80, ["--help"])
  const version = await terminalOutput(80, ["--version"])
  assert.ok(help.stdout.startsWith("\n  "))
  const [logo, caption, helpText] = help.stdout.trimStart().split("\n\n")
  const lines = logo.split("\n")
  assert.equal(caption, "  Def9 once. Ship everywhere. · v0.0.1")
  assert.match(lines.join("\n"), /^[█▀▄ \n]+$/)
  assert.equal(lines.length, 12)
  assert.match(lines[0], /████/)
  assert.match(lines.at(-1) ?? "", /█▄▄▀$/)
  assert.ok(lines.every((line) => line.length < 80))
  assert.match(helpText, /^Usage: def9/)
  assert.equal(
    version.stdout,
    help.stdout.slice(0, help.stdout.indexOf(helpText)) + "0.0.1\n"
  )
  const narrow = await terminalOutput(24, ["--version"])
  const compact = narrow.stdout.split("\n\n")[0].replace(/\n  v0\.0\.1$/, "")
  assert.match(compact.replace("def9.", ""), /^[█▀▄ \n]+$/)
  assert.match(compact, /█████  def9\./)
  assert.match(compact, /█▄▄▀$/)
  assert.ok(compact.split("\n").every((line) => line.length <= 22))
  const tiny = await terminalOutput(10, ["--version"])
  assert.equal(tiny.stdout, "\ndef9.\nv0.0.1\n\n0.0.1\n")

  const styled = await terminalOutput(80, ["--help"], { NO_COLOR: undefined })
  assert.match(styled.stdout, /\x1b\[2mDef9 once/)
  assert.match(styled.stdout, /\x1b\[1mUsage:\x1b\[22m/)
  assert.equal(stripVTControlCharacters(styled.stdout), help.stdout)
  for (const env of [{ CI: "1" }, { DEF9_CLI_NO_BANNER: "1" }]) {
    const hidden = await terminalOutput(80, ["--version"], env)
    assert.equal(hidden.stdout, "0.0.1\n")
  }
  const accessible = await terminalOutput(80, ["--help"], {
    INK_SCREEN_READER: "true",
  })
  assert.match(accessible.stdout, /^\nDef9 v0\.0\.1\n\nUsage:/)
})

test("prints Commander help outside a terminal and supports --help and --version", async () => {
  const { stdout } = await exec(process.execPath, [cli])
  const help = await exec(process.execPath, [cli, "--help"])
  assert.equal(stdout, help.stdout)
  assert.match(stdout, /^Usage: def9/)
  assert.doesNotMatch(stdout, /generate-server/)
  assert.match(stdout, /develop/)
  assert.match(stdout, /build +Compile the app/)
  assert.match(stdout, /tui/)
  const { stdout: version } = await exec(process.execPath, [cli, "--version"])
  assert.match(version, /^\d+\.\d+\.\d+\s*$/)
})

test("the light sweep preserves the artwork and settles on the static banner", () => {
  const staticRows = bannerRows(80)
  const movingRows = bannerRows(80, Math.floor(sweepFrames / 2))
  assert.notDeepEqual(movingRows, staticRows)
  assert.deepEqual(
    movingRows.map((row) => row.map((segment) => segment.text).join("")),
    staticRows.map(([segment]) => segment.text)
  )
  assert.deepEqual(bannerRows(80, sweepFrames), staticRows)
  assert.deepEqual(bannerRows(24, 5), bannerRows(24))
})

test("rejects unknown commands, excess arguments, and interactive mode without a terminal", async () => {
  await assert.rejects(exec(process.execPath, [cli, "unknown"]), {
    code: 1,
    stderr: "error: unknown command 'unknown'\n",
  })
  await assert.rejects(exec(process.execPath, [cli, "generate-server"]), {
    code: 1,
    stderr: /unknown command 'generate-server'/,
  })
  await assert.rejects(exec(process.execPath, [cli, "develop", "extra"]), {
    code: 1,
    stderr: /too many arguments/,
  })
  await assert.rejects(exec(process.execPath, [cli, "tui"]), {
    code: 1,
    stderr: /requires a terminal/,
  })
})
