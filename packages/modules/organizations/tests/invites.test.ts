import assert from "node:assert/strict"
import { test } from "node:test"

import { ownerRole, startTeam } from "./support/team.ts"

type Team = Awaited<ReturnType<typeof startTeam>>

/** Creates an invite and returns its token. */
async function tokenFrom(team: Team, as: string, roleId: string) {
  const { status, body } = await team.invite(as, roleId)
  assert.equal(status, 200)
  return body.data.token as string
}

const accept = (team: Team, as: string, token: string) =>
  team.call("/organizations/invites/accept", {
    method: "POST",
    body: { token },
    as,
  })

async function assertInvalid(team: Team, as: string, token: string) {
  const { status, body } = await accept(team, as, token)
  assert.deepEqual([status, body.error?.code], [400, "INVALID_INVITE"])
}

test("someone removed can't return with an invite they made", async () => {
  const team = await startTeam()
  try {
    const { manager, owner, roles } = team
    const own = await tokenFrom(team, manager, roles.manager)
    // A role without permissions takes nothing to give, so it needs the check too.
    const harmless = await tokenFrom(team, manager, roles.viewer)
    assert.equal((await team.remove(owner, "manager")).status, 200)
    await assertInvalid(team, manager, own)
    await assertInvalid(team, manager, harmless)
    assert.equal(await team.memberId("manager"), undefined)
  } finally {
    await team.close()
  }
})

test("a demoted owner's invites stop working", async () => {
  const team = await startTeam()
  try {
    const { owner, roles } = team
    const second = await team.join("second", ownerRole)
    const asOwner = await tokenFrom(team, second, ownerRole)
    const asViewer = await tokenFrom(team, second, roles.viewer)
    const demoted = await team.changeRole(owner, "second", roles.manager)
    assert.equal(demoted.status, 200)
    const guest = await team.signUp("guest@example.test", "Guest")
    await assertInvalid(team, guest, asOwner)
    // They may still invite viewers, so that invite works.
    assert.equal((await accept(team, guest, asViewer)).status, 200)
  } finally {
    await team.close()
  }
})

test("invites from staff stop working once they lose their app-wide role", async () => {
  const team = await startTeam()
  try {
    const { call, adminCookie, roles } = team
    const staff = await team.signUp("staff@example.test", "Staff")
    const session = await call("/auth/session", { as: staff })
    const roleId = await team.createRole("support", [
      "organizations:organizations.enter",
      "organizations:members.manage",
    ])
    const assignment = {
      method: "POST",
      body: { userId: session.body.data.user.id, roleId },
      as: adminCookie,
    }
    const assigned = await call("/auth/roles/assignments", assignment)
    assert.equal(assigned.status, 200)
    const used = await tokenFrom(team, staff, roles.viewer)
    const unused = await tokenFrom(team, staff, roles.viewer)
    const guest = await team.signUp("guest@example.test", "Guest")
    assert.equal((await accept(team, guest, used)).status, 200)

    const removed = await call("/auth/roles/assignments/remove", assignment)
    assert.equal(removed.status, 200)
    await assertInvalid(team, staff, unused)
  } finally {
    await team.close()
  }
})
