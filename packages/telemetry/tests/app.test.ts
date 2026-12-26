import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { promisify } from "node:util"

const entry = new URL("../dist/index.js", import.meta.url).href

/** Starts and stops an app that prints its reports, and returns them. */
async function runApp(
  t: TestContext,
  { times = 1, env = {} }: { times?: number; env?: NodeJS.ProcessEnv }
) {
  const home = await mkdtemp(join(tmpdir(), "def9 usage "))
  t.after(() => rm(home, { recursive: true, force: true }))
  const script = `
    const { countScreen, reportApp } = await import(${JSON.stringify(entry)})
    const app = reportApp({
      moduleIds: ["auth", "admin", "payroll"],
      write: (text) => console.log(text),
    })
    countScreen("auth"); countScreen("auth"); countScreen("custom")
    await app.close()`
  const runs = []
  for (let run = 0; run < times; run++) {
    const { stdout, stderr } = await promisify(execFile)(
      process.execPath,
      ["--input-type=module", "--eval", script],
      {
        env: {
          ...process.env,
          XDG_CONFIG_HOME: home,
          DO_NOT_TRACK: undefined,
          NODE_ENV: undefined,
          DEF9_TELEMETRY_DISABLED: undefined,
          DEF9_TELEMETRY_DEBUG: "1",
          ...env,
        },
      }
    )
    const reports = stderr
      .split("\n")
      .filter((line) => line.startsWith("Def9 usage data"))
      .map((line) => JSON.parse(line.slice(line.indexOf("{"))))
    runs.push({ stdout, reports })
  }
  return runs
}

test("counts an app's own modules and screens without naming them", async (t) => {
  const [{ stdout, reports }] = await runApp(t, {})
  assert.match(stdout, /anonymous usage data.*def9\.dev\/docs\/telemetry/)
  const [started, used] = reports
  assert.equal(started.event, "app started")
  assert.deepEqual(started.properties.modules, ["auth", "admin"])
  assert.equal(started.properties.customModules, 1)
  assert.equal(used.event, "admin used")
  assert.deepEqual(used.properties.screens, { auth: 2, custom: 1 })
  assert.doesNotMatch(JSON.stringify(reports), /payroll/)
})

test("shows the notice once, and reports restarts only in production", async (t) => {
  const names = (runs: Awaited<ReturnType<typeof runApp>>) =>
    runs.map(({ reports }) => reports.map(({ event }) => event))
  const development = await runApp(t, { times: 2 })
  assert.equal(development[1].stdout, "")
  assert.deepEqual(names(development), [
    ["app started", "admin used"],
    ["admin used"],
  ])
  const production = await runApp(t, {
    times: 2,
    env: { NODE_ENV: "production" },
  })
  assert.deepEqual(names(production)[1], ["app started", "admin used"])
})

test("an app that opted out says and reports nothing", async (t) => {
  const [run] = await runApp(t, { env: { DEF9_TELEMETRY_DISABLED: "true" } })
  assert.deepEqual(run, { stdout: "", reports: [] })
})
