import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, beforeEach, test } from "node:test"

import {
  disabledBy,
  isReporting,
  report,
  saveSettings,
  settingsFile,
  type UsageEvent,
} from "../dist/index.js"

const event: UsageEvent = {
  name: "cli command",
  properties: { command: "ui add", outcome: "succeeded" },
}
const nowhere = { url: "http://127.0.0.1:9/", key: "phc_test" }
const original = { ...process.env }
let folder: string

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "def9 usage "))
  process.env.XDG_CONFIG_HOME = folder
  for (const name of [
    "CI",
    "DO_NOT_TRACK",
    "NODE_ENV",
    "NODE_TEST_CONTEXT",
    "DEF9_TELEMETRY_DISABLED",
    "DEF9_TELEMETRY_DEBUG",
  ])
    delete process.env[name]
})
afterEach(async () => {
  for (const name of Object.keys(process.env))
    if (!(name in original)) delete process.env[name]
  Object.assign(process.env, original)
  await rm(folder, { recursive: true, force: true })
})

async function collector() {
  const bodies: string[] = []
  const server = createServer((request, response) => {
    let body = ""
    request.on("data", (chunk) => (body += chunk))
    request.on("end", () => {
      bodies.push(body)
      response.end("{}")
    })
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  const { port } = server.address() as AddressInfo
  return {
    bodies,
    to: { url: `http://127.0.0.1:${port}/batch/`, key: "phc_test" },
    close: () => new Promise((done) => server.close(done)),
  }
}

test("sends only the listed fields, under one random ID", async () => {
  const { bodies, to, close } = await collector()
  await report(event, { to })
  await report(event, { to })
  await close()
  assert.equal(bodies.length, 2)
  const [first, second] = bodies.map((body) => JSON.parse(body))
  assert.equal(first.api_key, "phc_test")
  const [sent] = first.batch
  assert.equal(sent.distinct_id, second.batch[0].distinct_id)
  assert.match(sent.distinct_id, /^[0-9a-f-]{36}$/)
  assert.deepEqual(Object.keys(sent).sort(), [
    "distinct_id",
    "event",
    "properties",
    "timestamp",
    "uuid",
  ])
  assert.deepEqual(Object.keys(sent.properties).sort(), [
    "$geoip_disable",
    "$process_person_profile",
    "arch",
    "command",
    "def9Version",
    "os",
    "outcome",
    "runtime",
    "runtimeVersion",
  ])
  assert.equal(sent.properties.$process_person_profile, false)
})

test("refuses a field or module name that isn't listed", async () => {
  const { bodies, to, close } = await collector()
  const properties = { ...event.properties, path: "/Users/ada/secret" }
  await report({ ...event, properties } as unknown as UsageEvent, { to })
  const app = { environment: "production", modules: ["payroll"] }
  await report(
    {
      name: "app started",
      properties: { ...app, customModules: 1 },
    } as unknown as UsageEvent,
    { to }
  )
  await close()
  assert.deepEqual(bodies, [])
})

test("sends nothing without a key, in CI, in tests or after opting out", async () => {
  assert.equal(isReporting(nowhere), true)
  assert.equal(isReporting({ ...nowhere, key: "" }), false)
  for (const [name, value] of [
    ["DEF9_TELEMETRY_DISABLED", "true"],
    // A typo still counts as opting out.
    ["DEF9_TELEMETRY_DISABLED", "ture"],
    ["DO_NOT_TRACK", "1"],
    ["CI", "true"],
    ["NODE_ENV", "test"],
  ]) {
    process.env[name] = value
    assert.equal(isReporting(nowhere), false, `${name}=${value}`)
    delete process.env[name]
  }
  saveSettings({ enabled: false })
  assert.equal(disabledBy(), "def9 telemetry disable")
  // Debugging must not print, or send, against someone's choice either.
  process.env.DEF9_TELEMETRY_DEBUG = "1"
  assert.equal(isReporting(nowhere), false)
  saveSettings({ enabled: true })
  assert.equal(isReporting(nowhere), true)
})

test("settings it can't read count as opting out", async () => {
  await mkdir(dirname(settingsFile()), { recursive: true })
  await writeFile(settingsFile(), `{ "enabled": fal`)
  assert.equal(isReporting(nowhere), false)
  assert.match(await readFile(settingsFile(), "utf8"), /fal$/)
})

test("an unreachable address costs neither an error nor a long wait", async () => {
  const started = performance.now()
  await report(event, { to: nowhere })
  assert.ok(performance.now() - started < 2_000)
})
