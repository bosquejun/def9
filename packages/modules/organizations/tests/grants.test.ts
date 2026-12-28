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
    // Outside organizations, this permission lets its holder give any role.
    const role = await team.createOwnRole("role manager", [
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

test("anyone may leave an organization", async () => {
  const team = await startTeam()
  try {
    const { manager, org } = team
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
      ["Owner", true],
      ["manager", true],
      ["renamer", true],
      ["viewer", true],
    ])
    // Knowing an ID, such as another member's role, reveals its name only.
    // Roles of the app, or of another organization, stay unnamed.
    await team.createRole("secret project", [])
    const other = await call("/organizations", {
      method: "POST",
      body: { name: "Other" },
      as: viewer,
    })
    const foreign = await team.createRole("foreign", [], {
      as: viewer,
      org: other.body.data.id,
    })
    const known = `?ids=${ownerRole},${roles.manager},rol_missing,${foreign}`
    assert.deepEqual(await choices(viewer, known), [
      ["Owner", false],
      ["manager", false],
      ["viewer", true],
    ])
  } finally {
    await team.close()
  }
})
