import assert from "node:assert/strict"
import { readdir } from "node:fs/promises"
import { test } from "node:test"

import { makeFolder, runApp } from "./support/run-app.ts"

test("counts an app's own modules and screens without naming them", async (t) => {
  const { stdout, reports } = await runApp({
    home: await makeFolder(t),
    root: await makeFolder(t),
  })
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
  const app = { home: await makeFolder(t), root: await makeFolder(t) }
  assert.deepEqual((await runApp(app)).events, ["app started", "admin used"])
  const restarted = await runApp(app)
  assert.equal(restarted.stdout, "")
  assert.deepEqual(restarted.events, ["admin used"])
  const live = { ...app, env: { NODE_ENV: "production" } }
  for (let run = 0; run < 2; run++)
    assert.deepEqual((await runApp(live)).events, ["app started", "admin used"])
})

test("an app that opted out says, reports and writes nothing", async (t) => {
  const root = await makeFolder(t)
  const run = await runApp({
    home: await makeFolder(t),
    root,
    env: { DEF9_TELEMETRY_DISABLED: "true" },
  })
  assert.deepEqual(run, { stdout: "", reports: [], events: [] })
  assert.deepEqual(await readdir(root), [])
})
