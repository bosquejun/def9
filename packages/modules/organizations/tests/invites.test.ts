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

test("a removed account's invites stop working", async () => {
  const team = await startTeam()
  try {
    const { adminCookie, call, roles } = team
    const second = await team.join("second", ownerRole)
    const asOwner = await tokenFrom(team, second, ownerRole)
    const asViewer = await tokenFrom(team, second, roles.viewer)
    const removed = await call(`/users/${await team.memberId("second")}`, {
      method: "DELETE",
      as: adminCookie,
    })
    assert.equal(removed.status, 200)
    const back = await team.signUp("back@example.test", "Back")
    for (const token of [asOwner, asViewer]) {
      const preview = await call("/organizations/invites/preview", {
        method: "POST",
        body: { token },
      })
      assert.equal(preview.body.error?.code, "INVALID_INVITE")
      await assertInvalid(team, back, token)
    }
  } finally {
    await team.close()
  }
})

test("a role ID that no role could have is refused", async () => {
  const team = await startTeam()
  try {
    for (const { status, body } of [
      await team.invite(team.owner, "rol_nothing"),
      await team.changeRole(team.owner, "viewer", "rol_nothing"),
    ])
      assert.deepEqual([status, body.error.code], [403, "ROLE_NOT_ALLOWED"])
  } finally {
    await team.close()
  }
})
