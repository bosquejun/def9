import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { testDatabase, testDb } from "@def9/test-support"

import { startApp } from "./support/app.ts"
import { ownerRole, startTeam } from "./support/team.ts"

const adminRole = "rol_system_admin-built-in"
type App = Awaited<ReturnType<typeof startApp>>

async function granted({ call, adminCookie }: App, role: string) {
  const { body } = await call(`/auth/roles/permissions/${role}`, {
    as: adminCookie,
  })
  return body.data.permissions as string[]
}

function setGrants(app: App, role: string, permissions: string[]) {
  return app.call(`/auth/roles/permissions/${role}`, {
    method: "PUT",
    body: { permissions },
    as: app.adminCookie,
  })
}

test("the Owner role holds what counts inside an organization, and stays there", async () => {
  const team = await startTeam()
  try {
    const { call, adminCookie } = team
    const permissions = await granted(team, ownerRole)
    assert.deepEqual(permissions, [
      "auth:apiKeys.manage",
      "auth:roles.manage",
      "organizations:members.manage",
      "organizations:organization.manage",
    ])
    assert.ok(
      (await granted(team, adminRole)).includes(
        "organizations:organizations.read"
      )
    )

    const beyond = [...permissions, "organizations:organizations.read"]
    const { status, body } = await setGrants(team, ownerRole, beyond)
    assert.deepEqual([status, body.error.code], [403, "ROLE_PROTECTED"])

    // It can't be held app-wide, by a person or a key, or be removed.
    const { body: session } = await call("/auth/session", { as: adminCookie })
    const assigned = await call("/auth/roles/assignments", {
      method: "POST",
      body: { userId: session.data.user.id, roleId: ownerRole },
      as: adminCookie,
    })
    assert.equal(assigned.body.error?.code, "ROLE_PROTECTED")
    const key = await call("/auth/api-keys", {
      method: "POST",
      body: { name: "robot", roleIds: [ownerRole] },
      as: adminCookie,
    })
    assert.equal(key.body.error?.code, "ROLE_NOT_ALLOWED")
    const removed = await call(`/auth/roles/${ownerRole}`, {
      method: "DELETE",
      as: adminCookie,
    })
    assert.equal(removed.status, 403)
    const names = await call("/auth/roles/names", { as: adminCookie })
    assert.ok(names.body.data.every((role: any) => role.id !== ownerRole))
  } finally {
    await team.close()
  }
})

test("changing what owners may do leaves the app's admins alone", async () => {
  const team = await startTeam()
  try {
    const { call, owner, org } = team
    const before = await granted(team, adminRole)
    const kept = ["organizations:members.manage"]
    assert.equal((await setGrants(team, ownerRole, kept)).status, 200)
    const rename = await call("/organizations/current", {
      method: "PATCH",
      body: { name: "Renamed" },
      as: owner,
      org,
    })
    assert.equal(rename.status, 403)
    assert.deepEqual(await granted(team, adminRole), before)
  } finally {
    await team.close()
  }
})

test("owners from before the Owner role keep the access they had", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-owner-role-"))
  try {
    const before = await startApp({}, [], directory)
    const { call } = before
    const dana = await before.signUp("dana@example.test", "Dana")
    const created = await call("/organizations", {
      method: "POST",
      body: { name: "Acme" },
      as: dana,
    })
    const org: string = created.body.data.id
    const invite = await call("/organizations/current/invites", {
      method: "POST",
      body: { roleId: ownerRole },
      as: dana,
      org,
    })
    // The app has a role of its own by that name, and gave admins, who
    // shared their role with owners, less than everything.
    const all = await granted(before, adminRole)
    const kept = all.filter(
      (name) => name !== "organizations:organization.manage"
    )
    assert.equal((await setGrants(before, adminRole, kept)).status, 200)
    await before.stop()

    const connection = await testDatabase({ directory }).open()
    try {
      const db = testDb<Record<string, Record<string, string>>>(connection)
      for (const table of ["organizations__members", "organizations__invites"])
        await db
          .updateTable(table)
          .set({ roleId: adminRole })
          .where("roleId", "=", ownerRole)
          .execute()
      await db
        .deleteFrom("def9_module_organizations_migrations")
        .where("name", ">=", "0007_owner_role")
        .execute()
      for (const [table, column] of [
        ["auth__role_permissions", "roleId"],
        ["auth__roles", "id"],
      ])
        await db.deleteFrom(table).where(column, "=", ownerRole).execute()
      const now = new Date().toISOString()
      await db
        .insertInto("auth__roles")
        .values({
          id: "rol_000000000000000000000",
          name: "Owner",
          createdAt: now,
          updatedAt: now,
        })
        .execute()
    } finally {
      await connection.close()
    }

    // An app that named the old role itself gets the new one too.
    const after = await startApp({ ownerRole: adminRole }, [], directory)
    try {
      const members = await after.call("/organizations/current/members", {
        as: dana,
        org,
      })
      assert.equal(members.body.data[0].roleId, ownerRole)
      assert.deepEqual(await granted(after, ownerRole), [
        "auth:apiKeys.manage",
        "auth:roles.manage",
        "organizations:members.manage",
      ])
      const { body: role } = await after.call(`/auth/roles/${ownerRole}`, {
        as: after.adminCookie,
      })
      assert.equal(role.data.name, "Organization owner")

      const left = await after.call("/organizations/current/leave", {
        method: "POST",
        as: dana,
        org,
      })
      assert.equal(left.body.error.code, "LAST_OWNER")
      const sam = await after.signUp("sam@example.test", "Sam")
      const joined = await after.call("/organizations/invites/accept", {
        method: "POST",
        body: { token: invite.body.data.token },
        as: sam,
      })
      assert.equal(joined.body.data.roleId, ownerRole)
    } finally {
      await after.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
