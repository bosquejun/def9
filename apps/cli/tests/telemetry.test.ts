import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import { cli } from "./support/project.ts"

/** Runs commands on a computer of their own, printing the usage data. */
async function computer(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "def9 usage "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const run = (...args: string[]) =>
    new Promise<{ stdout: string; stderr: string; reports: any[] }>((done) => {
      const env = {
        ...process.env,
        XDG_CONFIG_HOME: join(root, "config"),
        DEF9_TELEMETRY_DEBUG: "1",
        DEF9_TELEMETRY_DISABLED: undefined,
        DO_NOT_TRACK: undefined,
      }
      execFile(
        process.execPath,
        [cli, ...args],
        { cwd: root, env },
        (_error, stdout, stderr) => {
          const reports = stderr
            .split("\n")
            .filter((line) => line.startsWith("Def9 usage data"))
            .map((line) => JSON.parse(line.slice(line.indexOf("{"))))
          done({ stdout, stderr, reports })
        }
      )
    })
  return { root, run }
}

test("reports a command's name and outcome, never its arguments", async (t) => {
  const { run } = await computer(t)
  const { stderr, reports } = await run("ui", "add", "secret-thing")
  assert.match(stderr, /^Def9 collects anonymous usage data/)
  assert.equal(reports.length, 1)
  const { event, properties } = reports[0]
  assert.equal(event, "cli command")
  assert.equal(properties.command, "ui add")
  assert.equal(properties.outcome, "failed")
  assert.doesNotMatch(JSON.stringify(reports), /secret-thing/)

  const again = await run("migrate", "status")
  assert.doesNotMatch(again.stderr, /collects anonymous/)
  assert.equal(again.reports[0].properties.command, "migrate status")
  assert.equal(again.reports[0].id, reports[0].id)
})

test("def9 telemetry turns reports off and on for the computer", async (t) => {
  const { run } = await computer(t)
  const off = await run("telemetry", "disable")
  assert.match(off.stdout, /Usage data is off \(def9 telemetry disable\)/)
  assert.equal(off.stderr, "")
  const quiet = await run("check")
  assert.doesNotMatch(quiet.stderr, /usage data/)
  assert.match((await run("telemetry")).stdout, /Usage data is off/)
  assert.match((await run("telemetry", "enable")).stdout, /Usage data is on/)
  assert.equal((await run("check")).reports.length, 1)
})

test("the app's .env file turns off reports for its commands", async (t) => {
  const { root, run } = await computer(t)
  await writeFile(join(root, ".env"), "DEF9_TELEMETRY_DISABLED=true\n")
  assert.doesNotMatch((await run("check")).stderr, /usage data/)
})
