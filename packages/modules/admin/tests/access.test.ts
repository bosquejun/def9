import assert from "node:assert/strict"
import { test } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"
import { defineConfig, defineLogger } from "def9"
import { createApp } from "def9/server"

const setupToken = "a setup token of at least 32 characters"
const password = "a long enough password"

test("only a caller with admin:access gets into the admin", async (t) => {
  const warnings: string[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({
        write({ level, message }) {
          if (level === "warn") warnings.push(message)
        },
      }),
      framework: fastify({ port: 0, secureCookies: false }),
      database: sqlite({ filename: ":memory:" }),
      modules: [auth({ setupToken }), admin()],
    })
  )
  t.after(() => app.close())
  const address = await app.start()
  assert.ok(address)

  async function enter(path: string, body: object) {
    const response = await fetch(`${address}/api/v1/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    assert.equal(response.status, 200, path)
    return response.headers.getSetCookie()[0].split(";")[0]
  }
  const access = async (cookie = "") => {
    const response = await fetch(`${address}/api/v1/admin/access`, {
      headers: { cookie },
    })
    return response.status
  }

  const system = await enter("/setup", {
    token: setupToken,
    email: "admin@example.test",
    password,
  })
  const reader = await enter("/sign-up", {
    email: "reader@example.test",
    password,
  })
  assert.equal(await access(), 401)
  assert.equal(await access(reader), 403)
  assert.equal(await access(system), 200)

  // This test's folder has no build, which the app says rather than hides.
  assert.equal((await fetch(`${address}/admin`)).status, 404)
  assert.match(warnings.join("\n"), /admin isn't built.*Run def9 build/)
})

test("system_admin keeps admin:access, so the admin can't lock everyone out", async (t) => {
  const app = createApp(
    defineConfig({
      framework: fastify({ port: 0, secureCookies: false }),
      database: sqlite({ filename: ":memory:" }),
      modules: [auth({ setupToken }), admin()],
    })
  )
  t.after(() => app.close())
  await app.start()
  const manage = app.api(auth).asSystem("test")
  const id = "rol_system_admin-built-in"
  const {
    data: { permissions },
  } = await manage.getRolePermissions({ id })
  assert.ok(permissions.includes("admin:access"))

  await assert.rejects(
    manage.setRolePermissions({
      id,
      permissions: permissions.filter((name) => name !== "admin:access"),
    }),
    (error: { code?: string; message?: string }) =>
      error.code === "ROLE_PROTECTED" &&
      /admin:access/.test(error.message ?? "")
  )
})
