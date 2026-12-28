import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import adminModule from "@def9/admin"
import auth from "@def9/auth"
import { defaultTenantId, defineConfig, defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import feedback from "@def9/feedback"
import { createRestAdapter } from "@def9/http"
import organizations from "@def9/organizations"
import { openTestDatabase, testDatabase } from "@def9/test-support"

import baseline from "../migrations/0001_init.ts"
import organizationsMigration from "../migrations/0002_organizations.ts"

test("adding tenantId to populated feedback preserves the original records on replay", async (t) => {
  const db = await openTestDatabase()
  t.after(() => db.close())
  const table = async () =>
    (await db.describeTables()).find(({ name }) => name === "feedbacks")
  const initial = { "0001_init": baseline }
  await db.migrate({ getMigrations: async () => initial })
  assert.equal(
    (await table())?.columns.some(({ name }) => name === "tenantId"),
    false
  )
  const rows = ["First", "Second"].map((title, index) => ({
    id: "fbi_" + String(index).padStart(21, "0"),
    title,
    votes: index + 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  }))
  for (const row of rows) await db.insert("feedbacks", row)

  const upgrade = {
    getMigrations: async () => ({
      ...initial,
      "0002_organizations": organizationsMigration,
    }),
  }
  await db.migrate(upgrade)
  await db.migrate(upgrade)
  assert.equal(
    (await table())?.columns.find(({ name }) => name === "tenantId")?.nullable,
    false
  )
  assert.deepEqual(
    (await table())?.indexes?.map(({ columns }) => columns),
    [["tenantId"]]
  )
  const saved = await db.findMany("feedbacks", {
    select: [...Object.keys(rows[0]), "tenantId"],
    orderBy: [["id", "asc"]],
  })
  assert.deepEqual(
    saved.map((row) => {
      assert.ok(row && typeof row === "object")
      return { ...row }
    }),
    rows.map((row) => ({ ...row, tenantId: defaultTenantId }))
  )
})

test("a single-tenant board survives an upgrade without becoming the first signup's board", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "def9-board-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const credentials = {
    email: "admin@example.test",
    password: "test password for admin",
  }
  let token: string | undefined

  const board = { ...feedback(), migrations: "app" as const }
  async function start(multi: boolean) {
    const app = createApp(
      defineConfig({
        database: testDatabase({ directory }),
        logger: defineLogger({
          write({ message }) {
            token ??= /Setup token: (\S+)$/.exec(message)?.[1]
          },
        }),
        modules: multi
          ? [auth(), organizations(), board, adminModule()]
          : [auth(), board],
      })
    )
    await app.start()
    const routes = new Map(
      app.modules.map((runner) => [runner.id, createRestAdapter(runner)])
    )
    async function call(
      path: string,
      cookie?: string,
      tenant?: string,
      body?: object
    ) {
      const id = path.startsWith("feedbacks") ? "feedback" : path.split("/")[0]
      const adapter = routes.get(id)
      assert.ok(adapter)
      const headers = new Headers()
      if (cookie) headers.set("cookie", cookie)
      if (tenant) headers.set("def9-tenant", tenant)
      const response = await adapter.handle({
        url: "https://sample.test/api/v1/" + path,
        method: body ? "POST" : "GET",
        headers,
        body,
      })
      const result = await response.json()
      return {
        status: response.status,
        cookie: response.headers.get("set-cookie")?.split(";")[0],
        ...result,
      }
    }
    return { call, close: () => app.close() }
  }

  const solo = await start(false)
  try {
    const setup = await solo.call("auth/setup", undefined, undefined, {
      ...credentials,
      token,
    })
    assert.equal(setup.status, 200)
    assert.equal(
      (
        await solo.call("feedbacks", setup.cookie, undefined, {
          title: "Prior work",
        })
      ).status,
      201
    )
  } finally {
    await solo.close()
  }

  const { call, close } = await start(true)
  try {
    const admin = (
      await call("auth/sign-in", undefined, undefined, credentials)
    ).cookie
    const user = (
      await call("auth/sign-up", undefined, undefined, {
        email: "new@example.test",
        password: "long enough password",
      })
    ).cookie
    assert.ok(admin && user)
    assert.equal((await call("feedbacks")).status, 401)
    assert.equal((await call("feedbacks", user)).error.code, "TENANT_REQUIRED")
    const create = async (name: string) =>
      (await call("organizations", user, undefined, { name })).data.id
    const a = await create("Alpha")
    const b = await create("Beta")
    assert.equal((await call("admin/access", user)).status, 403)
    const access = await call("admin/access", user, a)
    assert.equal(access.status, 200)
    assert.ok(access.data.permissions.includes("organizations:members.manage"))
    assert.equal((await call("auth/roles", user)).status, 403)
    assert.equal((await call("auth/roles", user, a)).status, 200)
    assert.equal((await call("admin/access", user, "default")).status, 404)
    assert.ok(
      (await call("admin/access", admin)).data.permissions.includes(
        "auth:roles.manage"
      )
    )
    assert.deepEqual((await call("feedbacks", user, a)).data, [])
    assert.equal((await call("feedbacks", user, "default")).status, 404)
    const item = await call("feedbacks", user, a, { title: "For Alpha" })
    assert.equal(item.status, 201)
    assert.equal((await call("feedbacks", user, a)).data[0].title, "For Alpha")
    assert.deepEqual((await call("feedbacks", user, b)).data, [])
    assert.equal((await call("feedbacks/" + item.data.id, user, b)).status, 404)
    const waiting = async () =>
      (await call("organizations/default", admin)).data.waiting
    const listed = async () =>
      (await call("organizations/all", admin)).data.map(
        ({ name }: { name: string }) => name
      )
    assert.equal(await waiting(), true)
    assert.deepEqual(await listed(), ["Alpha", "Beta"])
    // It has no members yet, so not even the admin can open it.
    assert.equal((await call("feedbacks", admin, "default")).status, 404)
    const adopted = await call(
      "organizations/default/adopt",
      admin,
      undefined,
      { name: "Original" }
    )
    assert.equal(adopted.status, 200)
    assert.equal(await waiting(), false)
    assert.deepEqual(await listed(), ["Alpha", "Beta", "Original"])
    assert.equal(
      (await call("feedbacks", admin, adopted.data.id)).data[0].title,
      "Prior work"
    )
    assert.equal((await call("feedbacks", user, "default")).status, 404)
  } finally {
    await close()
  }
})
