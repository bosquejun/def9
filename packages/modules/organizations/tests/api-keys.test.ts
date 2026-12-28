// An organization's API key works inside it, and nowhere else.
import assert from "node:assert/strict"
import { test } from "node:test"

import { ownerRole, startTeam } from "./support/team.ts"

type Team = Awaited<ReturnType<typeof startTeam>>
type Caller = { as?: string; bearer?: string; org?: string }

const path = "/auth/api-keys"
const create = ({ call }: Team, caller: Caller, roleIds: string[] = []) =>
  call(path, { method: "POST", body: { name: "robot", roleIds }, ...caller })

async function mint(team: Team, roleIds: string[]) {
  const { owner: as, org } = team
  const { status, body } = await create(team, { as, org }, roleIds)
  assert.equal(status, 200)
  return { id: body.data.id as string, bearer: `Bearer ${body.data.key}` }
}

test("an organization's key works inside it, with its roles", async () => {
  const team = await startTeam()
  try {
    const { call, org, roles } = team
    const { bearer } = await mint(team, [roles.manager])
    const inside = (route: string, method = "GET", body?: object) =>
      call(`/organizations/current${route}`, { bearer, org, method, body })

    assert.equal((await inside("")).body.data.id, org)
    assert.equal((await inside("/members")).body.data.length, 3)
    assert.equal((await inside("", "PATCH", { name: "Taken" })).status, 403)
    // The slug names the same organization.
    const bySlug = await call("/organizations/current", { bearer, org: "acme" })
    assert.equal(bySlug.status, 200)

    // It gives no more access than it has, and its invites work.
    const refused = await inside("/invites", "POST", { roleId: ownerRole })
    assert.equal(refused.body.error.code, "ROLE_NOT_ALLOWED")
    const invite = await inside("/invites", "POST", { roleId: roles.viewer })
    const guest = await team.signUp("guest@example.test", "Guest")
    const joined = await call("/organizations/invites/accept", {
      method: "POST",
      body: { token: invite.body.data.token },
      as: guest,
    })
    assert.equal(joined.status, 200)

    // Without a role it reaches what any member does, and no more.
    const bare = await mint(team, [])
    const read = await call("/organizations/current/members", {
      bearer: bare.bearer,
      org,
    })
    assert.equal(read.status, 200)
    const manage = await call("/organizations/current/invites", {
      bearer: bare.bearer,
      org,
    })
    assert.equal(manage.status, 403)
  } finally {
    await team.close()
  }
})

test("an organization's key does nothing outside it, even as its owner", async () => {
  const team = await startTeam()
  try {
    const { call, org, manager } = team
    const { bearer } = await mint(team, [ownerRole])
    const other = await call("/organizations", {
      method: "POST",
      body: { name: "Other" },
      as: manager,
    })
    const refused = await call("/organizations/current", {
      bearer,
      org: other.body.data.id,
    })
    assert.equal(refused.body.error.code, "TENANT_NOT_FOUND")
    const own = await call("/organizations/current", {
      method: "PATCH",
      body: { name: "Acme Inc" },
      bearer,
      org,
    })
    assert.equal(own.status, 200)
    for (const inside of [undefined, org]) {
      for (const route of [
        "/organizations/all",
        "/auth/roles/names",
        "/auth/roles",
      ]) {
        const { status } = await call(route, { bearer, org: inside })
        // Inside, it sees the organization's roles.
        const own = inside && route === "/auth/roles"
        assert.equal(status, own ? 200 : 403, route)
      }
    }
    // Keys never make keys, so a stolen one can't outlive its revocation.
    const minted = await create(team, { bearer, org })
    assert.equal(minted.body.error.code, "SIGN_IN_REQUIRED")

    await call("/organizations/current", { method: "DELETE", bearer, org })
    const gone = await call("/organizations/current", { bearer, org })
    assert.equal(gone.body.error.code, "TENANT_NOT_FOUND")
  } finally {
    await team.close()
  }
})

test("each organization and the app manage only their own keys", async () => {
  const team = await startTeam()
  try {
    const { call, org, owner, manager, adminCookie } = team
    const app = await create(team, { as: adminCookie })
    const own = await mint(team, [])
    const other = await call("/organizations", {
      method: "POST",
      body: { name: "Other" },
      as: manager,
    })
    const ids = async (caller: Caller) =>
      (await call(path, caller)).body.data.map(({ id }: { id: string }) => id)
    const elsewhere = { as: manager, org: other.body.data.id as string }
    assert.deepEqual(await ids({ as: owner, org }), [own.id])
    assert.deepEqual(await ids({ as: adminCookie }), [app.body.data.id])
    assert.deepEqual(await ids(elsewhere), [])

    const revoke = (caller: Caller, id: string) =>
      call(`${path}/revoke`, { method: "POST", body: { id }, ...caller })
    for (const [caller, id] of [
      [elsewhere, own.id],
      [{ as: adminCookie }, own.id],
      [{ as: owner, org }, app.body.data.id],
    ] as const) {
      const { body } = await revoke(caller, id)
      assert.equal(body.error?.code, "API_KEY_NOT_FOUND")
    }
    // Members need the permission, and it reaches their organization only.
    for (const caller of [
      { as: manager, org },
      { as: owner },
      { as: owner, org: other.body.data.id },
      { as: adminCookie, org },
    ]) {
      const { status } = await create(team, caller)
      assert.ok(status === 403 || status === 404, String(status))
    }
    assert.equal((await revoke({ as: owner, org }, own.id)).status, 200)
    const after = await call("/organizations/current", {
      bearer: own.bearer,
      org,
    })
    assert.equal(after.status, 401)
  } finally {
    await team.close()
  }
})

test("nobody gives an organization's key more access than they have there", async () => {
  const team = await startTeam()
  try {
    const { org, roles } = team
    const role = await team.createOwnRole("key manager", [
      "auth:apiKeys.manage",
    ])
    const as = await team.join("keys", role)
    for (const roleId of [ownerRole, roles.manager]) {
      const { body } = await create(team, { as, org }, [roleId])
      assert.equal(body.error?.code, "ROLE_NOT_ALLOWED")
    }
    assert.equal((await create(team, { as, org }, [role])).status, 200)
  } finally {
    await team.close()
  }
})
