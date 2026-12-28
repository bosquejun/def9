import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { testDatabase, testDb } from "@def9/test-support"

import { startApp } from "./support/app.ts"
import { ownerRole } from "./support/team.ts"

test("a new app shows no existing data, and keeps its place reserved", async () => {
  const app = await startApp()
  try {
    const as = app.adminCookie
    const all = await app.call("/organizations/all", { as })
    assert.deepEqual(all.body.data, [])
    const existing = await app.call("/organizations/default", { as })
    assert.deepEqual(existing.body.data, { waiting: false })
    const dana = await app.signUp("dana@example.test", "Dana")
    assert.equal(
      (await app.call("/organizations/default", { as: dana })).status,
      403
    )

    // Nobody can open it, and staff can't manage it as an organization yet.
    // That would keep anyone from adopting data that a tool adds later.
    const inside = await app.call("/organizations/current", {
      as,
      org: "default",
    })
    assert.equal(inside.body.error.code, "TENANT_NOT_FOUND")
    const refused = await Promise.all([
      app.call("/organizations/all/default", { as }),
      app.call("/organizations/all/default", {
        method: "PATCH",
        body: { name: "Renamed" },
        as,
      }),
      app.call("/organizations/all/default", { method: "DELETE", as }),
      app.call("/organizations/all/owner-invites/default", {
        method: "POST",
        body: {},
        as,
      }),
    ])
    for (const { status, body } of refused) {
      assert.deepEqual([status, body.error.code], [409, "NOT_ADOPTED"])
    }
  } finally {
    await app.close()
  }
})

test("an old invite into existing data can't keep anyone from adopting it", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-adopt-"))
  try {
    const before = await startApp({}, [], directory)
    const as = before.adminCookie
    const body = { name: "Acme" }
    const acme = await before.call("/organizations", {
      method: "POST",
      as,
      body,
    })
    const invite = await before.call("/organizations/current/invites", {
      method: "POST",
      body: { roleId: ownerRole },
      as,
      org: acme.body.data.id,
    })
    await before.stop()
    // As if staff had made it before that was refused.
    const connection = await testDatabase({ directory }).open()
    try {
      await testDb<{ organizations__invites: { organizationId: string } }>(
        connection
      )
        .updateTable("organizations__invites")
        .set({ organizationId: "default" })
        .execute()
    } finally {
      await connection.close()
    }

    const after = await startApp({}, [], directory)
    try {
      const dana = await after.signUp("dana@example.test", "Dana")
      const joined = await after.call("/organizations/invites/accept", {
        method: "POST",
        body: { token: invite.body.data.token },
        as: dana,
      })
      assert.equal(joined.body.error.code, "INVALID_INVITE")
      const adopted = await after.call("/organizations/default/adopt", {
        method: "POST",
        body: { name: "Original" },
        as: after.adminCookie,
      })
      assert.equal(adopted.status, 200)
      const all = await after.call("/organizations/all", {
        as: after.adminCookie,
      })
      assert.deepEqual(
        all.body.data.map(({ name }: { name: string }) => name),
        ["Acme", "Original"]
      )
      // From then on it's like any other organization.
      const removed = await after.call("/organizations/current", {
        method: "DELETE",
        as: after.adminCookie,
        org: "default",
      })
      assert.equal(removed.status, 200)
    } finally {
      await after.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test("only an app-wide grant can adopt existing data, once", async () => {
  const app = await startApp()
  try {
    const as = await app.signUp("owner@example.test", "Owner")
    const body = { name: "Existing team" }
    const own = await app.call("/organizations", { method: "POST", as, body })
    const path = "/organizations/default/adopt"
    assert.equal(
      (await app.call("/organizations/current", { as, org: "default" })).status,
      404
    )
    for (const org of [undefined, own.body.data.id]) {
      assert.equal(
        (await app.call(path, { method: "POST", as, body, org })).status,
        403
      )
    }
    const adopt = () =>
      app.call(path, { method: "POST", as: app.adminCookie, body })
    const results = await Promise.all([adopt(), adopt()])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
    const mine = await app.call("/organizations", { as: app.adminCookie })
    assert.equal(mine.body.data.length, 1)
    assert.equal(mine.body.data[0].id, "default")
    assert.equal(mine.body.data[0].roleId, ownerRole)
    assert.equal(
      (await app.call("/organizations/current", { as, org: "default" })).status,
      404
    )
  } finally {
    await app.close()
  }
})
