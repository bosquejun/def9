import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test, type TestContext } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig, defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { testDatabase } from "@def9/test-support"

const setupToken = "a setup token of at least 32 characters"
const password = "a long enough password"

type Report = {
  event: string
  id: string
  properties: Record<string, unknown>
}
const reports: Report[] = []
const original = { ...process.env }
const write = process.stderr.write
const folder = mkdtempSync(join(tmpdir(), "def9 usage "))

// Debugging prints each report, even in tests, and sends none.
before(() => {
  process.env.XDG_CONFIG_HOME = folder
  process.env.DEF9_TELEMETRY_DEBUG = "1"
  process.env.NODE_ENV = "production"
  process.env.DEF9_DATABASE_MIGRATIONS = "apply"
  delete process.env.DO_NOT_TRACK
  delete process.env.DEF9_TELEMETRY_DISABLED
  process.stderr.write = ((text: string, ...rest: never[]) => {
    if (!String(text).startsWith("Def9 usage data"))
      return write.call(process.stderr, text, ...rest)
    reports.push(JSON.parse(text.slice(text.indexOf("{"))))
    return true
  }) as typeof process.stderr.write
})
after(() => {
  process.stderr.write = write
  for (const name of Object.keys(process.env))
    if (!(name in original)) delete process.env[name]
  Object.assign(process.env, original)
  rmSync(folder, { recursive: true, force: true })
})

async function start(t: TestContext, enabled = true) {
  reports.length = 0
  const directory = mkdtempSync(join(folder, "app "))
  const logs: string[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write: ({ message }) => void logs.push(message) }),
      framework: fastify({ port: 0, secureCookies: false }),
      database: testDatabase({ directory }),
      modules: [auth({ setupToken }), admin({ enabled })],
    })
  )
  t.after(() => app.close())
  const address = await app.start()
  async function call(
    method: string,
    path: string,
    { cookie = "", body }: { cookie?: string; body?: object } = {}
  ) {
    const response = await fetch(`${address}/api/v1/${path}`, {
      method,
      headers: { cookie, "content-type": "application/json" },
      body: body && JSON.stringify(body),
    })
    const { data, error } = (await response.json()) as any
    const cookies = response.headers.getSetCookie()[0]?.split(";")[0]
    return { status: response.status, data, error, session: cookies }
  }
  const { session: system = "" } = await call("POST", "auth/setup", {
    body: { token: setupToken, email: "admin@example.test", password },
  })
  const choose = (shares: boolean, cookie = system) =>
    call("POST", "admin/usage-choice", { cookie, body: { shares } })
  const access = async (cookie = system) =>
    (await call("GET", "admin/access", { cookie })).data
  return { app, logs, call, choose, access, system }
}

test("an app with an admin sends nothing until someone decides", async (t) => {
  const { app, logs, call, choose, access, system } = await start(t)
  assert.doesNotMatch(logs.join("\n"), /anonymous usage data/)
  const { asksAboutUsage, collectsUsage } = await access()
  assert.deepEqual([asksAboutUsage, collectsUsage], [true, false])
  await call("POST", "admin/usage", {
    cookie: system,
    body: { screen: "auth" },
  })

  assert.equal((await choose(false)).status, 200)
  assert.equal((await access()).asksAboutUsage, false)
  await call("POST", "admin/usage", {
    cookie: system,
    body: { screen: "auth" },
  })
  await app.close()
  assert.deepEqual(reports, [])
})

test("turning the admin off leaves the choice to its API", async (t) => {
  const { app, logs, choose } = await start(t, false)
  assert.doesNotMatch(logs.join("\n"), /anonymous usage data/)
  assert.deepEqual(reports, [])
  assert.equal((await choose(false)).status, 200)
  await app.close()
  assert.deepEqual(reports, [])
})

test("an app that shares reports under one random ID, with nothing about anyone", async (t) => {
  const { app, call, choose, system } = await start(t)
  const open = () =>
    call("POST", "admin/usage", { cookie: system, body: { screen: "auth" } })
  await choose(true)
  await choose(true)
  await open()
  await choose(false)
  await open()
  const { data } = await call("GET", "admin/usage-choice", { cookie: system })
  assert.equal(data.shares, false)
  await choose(true)
  await open()
  await app.close()

  // Saving the same answer again isn't news, and what was counted before the
  // app stopped sharing is dropped.
  assert.deepEqual(
    reports.map(({ event }) => event),
    ["app started", "app started", "admin used"]
  )
  assert.deepEqual(reports[2].properties.screens, { auth: 1 })
  assert.equal(new Set(reports.map(({ id }) => id)).size, 1)
  for (const report of reports) {
    assert.equal(report.properties.$process_person_profile, false)
    assert.doesNotMatch(JSON.stringify(report), /example\.test|usr_/)
  }
})

test("only someone with the permission is asked and may decide", async (t) => {
  const { app, call, choose, access } = await start(t)
  const { session: reader = "", data } = await call("POST", "auth/sign-up", {
    body: { email: "reader@example.test", password },
  })
  const manage = app.api(auth).asSystem("test")
  const { data: role } = await manage.createRole({ name: "Reader" })
  await manage.setRolePermissions({
    id: role.id,
    permissions: ["admin:access"],
  })
  await manage.assignRole({ userId: data.user.id, roleId: role.id })
  assert.equal((await access(reader)).asksAboutUsage, false)
  assert.equal((await choose(true, reader)).status, 403)
  assert.equal((await choose(true, "")).status, 401)
  const read = await call("GET", "admin/usage-choice", { cookie: reader })
  assert.equal(read.status, 403)
})

test("nobody is asked where usage data is turned off", async (t) => {
  process.env.DEF9_TELEMETRY_DISABLED = "true"
  t.after(() => delete process.env.DEF9_TELEMETRY_DISABLED)
  const { access, call, system } = await start(t)
  assert.equal((await access()).asksAboutUsage, false)
  const { data } = await call("GET", "admin/usage-choice", { cookie: system })
  assert.equal(data.disabledBy, "DEF9_TELEMETRY_DISABLED")
})
