// What happens to organizations when someone who belongs to them loses their account.
import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import { ownerRole, startTeam } from "./support/team.ts"

const organizations = "/organizations"

async function start(t: TestContext) {
  const team = await startTeam()
  t.after(() => team.close())
  const { call, adminCookie } = team
  const userId = async (as: string) =>
    (await call("/auth/session", { as })).body.data.user.id as string
  return {
    ...team,
    userId,
    removeAccount: async (as: string) =>
      call(`/users/${await userId(as)}`, { method: "DELETE", as: adminCookie }),
    create: async (as: string, name: string) =>
      (await call(organizations, { method: "POST", body: { name }, as })).body
        .data.id as string,
    members: async (as: string, org: string) =>
      (await call(`${organizations}/current/members`, { as, org })).body
        .data as { id: string; email: string }[],
    leave: (as: string, org: string) =>
      call(`${organizations}/current/leave`, {
        method: "POST",
        body: {},
        as,
        org,
      }),
  }
}

test("an organization's only owner can't lose their account", async (t) => {
  const team = await start(t)
  const { owner, org } = team
  const before = await team.members(owner, org)
  const refused = await team.removeAccount(owner)
  assert.deepEqual(
    [refused.status, refused.body.error.code, refused.body.error.message],
    [
      409,
      "IN_USE",
      "They're the only owner of Acme. Have them make someone else an owner first, or remove the organization.",
    ]
  )
  // Nothing changed, and they still have their session.
  assert.deepEqual(await team.members(owner, org), before)

  await team.join("second", ownerRole)
  assert.equal((await team.removeAccount(owner)).status, 200)
})

test("being an only owner anywhere keeps every membership", async (t) => {
  const team = await start(t)
  const { owner, org } = team
  const second = await team.join("second", ownerRole)
  for (const name of ["Dunes", "Cliff", "Brook", "Atoll"])
    await team.create(second, name)
  const refused = await team.removeAccount(second)
  assert.match(
    refused.body.error.message,
    /only owner of Atoll, Brook, Cliff and 1 more\./
  )
  assert.equal((await team.members(owner, org)).length, 4)
})

test("a removed account leaves its organizations", async (t) => {
  const team = await start(t)
  const { owner, org, viewer } = team
  const second = await team.join("second", ownerRole)
  const gone = [await team.userId(viewer), await team.userId(second)]
  assert.equal((await team.removeAccount(viewer)).status, 200)
  assert.equal((await team.removeAccount(second)).status, 200)
  const left = (await team.members(owner, org)).map(({ id }) => id)
  assert.equal(left.length, 2)
  assert.ok(gone.every((id) => !left.includes(id)))
  // The one who's gone no longer counts as another owner.
  const leaving = await team.leave(owner, org)
  assert.equal(leaving.body.error.code, "LAST_OWNER")
})

test("two owners can't both go at the same moment", async (t) => {
  const team = await start(t)
  const { owner, org, adminCookie, call } = team
  const second = await team.join("second", ownerRole)
  const outcomes = await Promise.all([
    team.removeAccount(owner),
    team.removeAccount(second),
  ])
  assert.deepEqual(outcomes.map(({ status }) => status).sort(), [200, 409])
  const { body } = await call(`${organizations}/all/${org}`, {
    as: adminCookie,
  })
  assert.equal(body.data.hasOwner, true)
})

test("an admin who can't be removed keeps their organizations", async (t) => {
  const team = await start(t)
  const { adminCookie, owner, org } = team
  const invite = await team.invite(owner, ownerRole)
  await team.call(`${organizations}/invites/accept`, {
    method: "POST",
    body: { token: invite.body.data.token },
    as: adminCookie,
  })
  const refused = await team.removeAccount(adminCookie)
  assert.equal(refused.body.error.code, "FORBIDDEN")
  const { length } = await team.members(owner, org)
  assert.equal(length, 4)
})
