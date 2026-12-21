import assert from "node:assert/strict"
import { test } from "node:test"

import { ownerRole, startTeam } from "./support/team.ts"

function assertRefused(response: { status: number; body: any }) {
  assert.deepEqual(
    [response.status, response.body.error?.code],
    [403, "ROLE_NOT_ALLOWED"]
  )
}

test("a member manager can't give anyone more access than they have", async () => {
  const team = await startTeam()
  try {
    const { manager, roles } = team
    for (const role of [ownerRole, roles.renamer]) {
      assertRefused(await team.changeRole(manager, "manager", role))
      assertRefused(await team.changeRole(manager, "viewer", role))
      assertRefused(await team.invite(manager, role))
    }
    // What their own role covers still works.
    assert.equal((await team.invite(manager, roles.viewer)).status, 200)
    assert.equal((await team.invite(manager, roles.manager)).status, 200)
    const promoted = await team.changeRole(manager, "viewer", roles.manager)
    assert.equal(promoted.body.data.roleId, roles.manager)
  } finally {
    await team.close()
  }
})

test("a member manager can't demote or remove someone with more access", async () => {
  const team = await startTeam()
  try {
    const { manager, owner, roles } = team
    // With two owners, LAST_OWNER doesn't protect either of them.
    await team.join("second", ownerRole)
    assertRefused(await team.changeRole(manager, "second", roles.viewer))
    assertRefused(await team.remove(manager, "second"))
    assert.ok(await team.memberId("second"))

    assert.equal((await team.remove(manager, "viewer")).status, 200)
    assert.equal((await team.remove(owner, "second")).status, 200)
  } finally {
    await team.close()
  }
})

test("managing roles inside an organization doesn't open every role", async () => {
  const team = await startTeam()
  try {
    // Roles are app-wide, so this permission does nothing inside a tenant.
    const role = await team.createRole("role manager", [
      "organizations:members.manage",
      "auth:roles.manage",
    ])
    const person = await team.join("climber", role)
    assertRefused(await team.changeRole(person, "climber", ownerRole))
    assertRefused(await team.invite(person, ownerRole))
  } finally {
    await team.close()
  }
})

test("roles held in one organization grant nothing in another", async () => {
  const team = await startTeam()
  try {
    const { manager, roles } = team
    // The manager owns an organization of their own.
    const own = await team.call("/organizations", {
      method: "POST",
      body: { name: "Mine" },
      as: manager,
    })
    assert.equal(own.status, 201)
    assertRefused(await team.invite(manager, ownerRole))
    assertRefused(await team.changeRole(manager, "viewer", roles.renamer))
  } finally {
    await team.close()
  }
})

test("staff grant any role, and anyone may leave", async () => {
  const team = await startTeam()
  try {
    const { adminCookie, manager, org } = team
    assert.equal((await team.invite(adminCookie, ownerRole)).status, 200)
    const promoted = await team.changeRole(adminCookie, "viewer", ownerRole)
    assert.equal(promoted.status, 200)
    const left = await team.call("/organizations/current/leave", {
      method: "POST",
      as: manager,
      org,
    })
    assert.equal(left.status, 200)
  } finally {
    await team.close()
  }
})

test("people choose only from roles they may give, and see names of known ones", async () => {
  const team = await startTeam()
  try {
    const { call, manager, viewer, owner, org, roles } = team
    async function choices(as: string, query = "") {
      const path = `/auth/roles/choices${query}`
      const { status, body } = await call(path, { as, org })
      assert.equal(status, 200)
      return body.data.map((role: { name: string; grantable: boolean }) => [
        role.name,
        role.grantable,
      ])
    }
    assert.deepEqual(await choices(manager), [
      ["manager", true],
      ["viewer", true],
    ])
    assert.deepEqual(await choices(owner), [
      ["manager", true],
      ["renamer", true],
      ["system_admin", true],
      ["viewer", true],
    ])
    // Knowing an ID, such as another member's role, reveals its name only.
    const known = `?ids=${ownerRole},${roles.manager},rol_missing`
    assert.deepEqual(await choices(viewer, known), [
      ["manager", false],
      ["system_admin", false],
      ["viewer", true],
    ])
  } finally {
    await team.close()
  }
})
