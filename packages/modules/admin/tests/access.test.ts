import assert from "node:assert/strict"
import { test } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig, defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { sqlite } from "@def9/sqlite"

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
    const { data } = (await response.json()) as {
      data: { user: { id: string } }
    }
    return {
      cookie: response.headers.getSetCookie()[0].split(";")[0],
      userId: data.user.id,
    }
  }
  const access = async (cookie = "") => {
    const response = await fetch(`${address}/api/v1/admin/access`, {
      headers: { cookie },
    })
    return response.status
  }

  const { cookie: system } = await enter("/setup", {
    token: setupToken,
    email: "admin@example.test",
    password,
  })
  const { cookie: reader, userId } = await enter("/sign-up", {
    email: "reader@example.test",
    password,
  })
  assert.equal(await access(), 401)
  assert.equal(await access(reader), 403)
  assert.equal(await access(system), 200)

  // Counting a screen needs the same permission as opening the admin.
  const count = async (cookie: string, screen = "auth") => {
    const response = await fetch(`${address}/api/v1/admin/usage`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ screen }),
    })
    return response.status
  }
  assert.equal(await count(""), 401)
  assert.equal(await count(reader), 403)
  assert.equal(await count(system), 200)
  assert.equal(await count(system, "payroll"), 400)

  // Changing the role must change both the reported grants and real access
  // on the same session, without a fresh sign-in.
  const manage = app.api(auth).asSystem("test")
  const { data: role } = await manage.createRole({ name: "Reader" })
  const permissions = ["admin:access", "auth:users.list"]
  await manage.setRolePermissions({ id: role.id, permissions })
  await manage.assignRole({ userId, roleId: role.id })
  const read = (path: string) =>
    fetch(address + "/api/v1/" + path, { headers: { cookie: reader } })
  const result = await read("admin/access")
  assert.equal(result.status, 200)
  const { data } = (await result.json()) as {
    data: { userId: string; permissions: string[] }
  }
  assert.equal(data.userId, userId)
  assert.deepEqual(data.permissions.sort(), permissions)
  assert.equal((await read("users")).status, 200)
  assert.equal((await read("auth/roles")).status, 403)
  await manage.setRolePermissions({
    id: role.id,
    permissions: ["admin:access"],
  })
  assert.equal((await read("users")).status, 403)
  await manage.removeRole({ userId, roleId: role.id })
  assert.equal(await access(reader), 403)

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
