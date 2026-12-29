// Roles that one organization makes for itself.
import assert from "node:assert/strict"
import { test } from "node:test"

import { ownerRole, startTeam } from "./support/team.ts"

type Team = Awaited<ReturnType<typeof startTeam>>
type Caller = { as?: string; bearer?: string; org?: string }

const adminRole = "rol_system_admin-built-in"
const manageRoles = "auth:roles.manage"

function api({ call }: Team, caller: Caller) {
  const send = async (path: string, method = "GET", body?: object) => {
    const response = await call(path, { method, body, ...caller })
    return { ...response, code: response.body.error?.code }
  }
  return {
    list: async () =>
      (await send("/auth/roles")).body.data.map(({ name }: any) => name).sort(),
    get: (id: string) => send(`/auth/roles/${id}`),
    create: (name: string) => send("/auth/roles", "POST", { name }),
    rename: (id: string, name: string) =>
      send(`/auth/roles/${id}`, "PATCH", { name }),
    remove: (id: string) => send(`/auth/roles/${id}`, "DELETE"),
    grants: (id: string) => send(`/auth/roles/permissions/${id}`),
    grant: (id: string, permissions: string[]) =>
      send(`/auth/roles/permissions/${id}`, "PUT", { permissions }),
    permissions: () => send("/auth/roles/permissions"),
    choices: async () =>
      (await send("/auth/roles/choices")).body.data.map(({ id }: any) => id),
  }
}

async function secondOrganization(team: Team) {
  const { body } = await team.call("/organizations", {
    method: "POST",
    body: { name: "Other" },
    as: team.manager,
  })
  const caller = { as: team.manager, org: body.data.id as string }
  return { ...caller, roles: api(team, caller) }
}

test("an owner makes roles that only their organization has", async () => {
  const team = await startTeam()
  try {
    const { owner, org, adminCookie, roles } = team
    const acme = api(team, { as: owner, org })
    const other = await secondOrganization(team)
    const app = api(team, { as: adminCookie })

    const mine = ["Owner", "manager", "renamer", "viewer"]
    assert.deepEqual(await acme.list(), mine)
    assert.deepEqual(await other.roles.list(), ["Owner"])
    // Everyone has the built-in ones, so an organization has no use for them.
    const builtIn = ["Owner", "authenticated", "public", "system_admin"]
    assert.deepEqual(await app.list(), builtIn)

    // Two organizations may use the same name, but not twice in one.
    const twin = await other.roles.create("manager")
    assert.equal(twin.status, 201)
    assert.equal((await acme.create("manager")).code, "ROLE_NAME_TAKEN")
    assert.equal((await acme.create("Owner")).code, "ROLE_NAME_TAKEN")
    assert.equal((await app.create("manager")).status, 201)

    // Everyone else gets the answer for a role that doesn't exist.
    for (const outsider of [other.roles, app]) {
      const id = roles.manager
      assert.equal((await outsider.get(id)).status, 404)
      assert.equal((await outsider.grants(id)).code, "ROLE_NOT_FOUND")
      assert.equal((await outsider.rename(id, "x")).code, "ROLE_NOT_FOUND")
      assert.equal((await outsider.grant(id, [])).code, "ROLE_NOT_FOUND")
      assert.equal((await outsider.remove(id)).status, 404)
    }
    assert.ok(!(await other.roles.choices()).includes(roles.manager))
    assert.ok((await acme.choices()).includes(roles.manager))

    assert.equal((await acme.rename(roles.viewer, "guest")).status, 200)
    assert.equal((await acme.remove(roles.renamer)).status, 200)
    assert.deepEqual(await acme.list(), ["Owner", "guest", "manager"])
  } finally {
    await team.close()
  }
})

test("a role is held only where it belongs", async () => {
  const team = await startTeam()
  try {
    const { call, owner, org, adminCookie, roles } = team
    const other = await secondOrganization(team)
    const app = await team.createRole("support", ["auth:users.list"])
    const foreign = (await other.roles.create("foreign")).body.data.id

    // A role of the app, or of another organization, is refused by its ID.
    for (const roleId of [app, foreign, adminRole]) {
      for (const response of [
        await team.invite(owner, roleId),
        await team.changeRole(owner, "viewer", roleId),
        await call("/auth/api-keys", {
          method: "POST",
          body: { name: "robot", roleIds: [roleId] },
          as: owner,
          org,
        }),
      ]) {
        const { code } = response.body.error
        assert.ok(["ROLE_NOT_ALLOWED", "ROLE_NOT_FOUND"].includes(code), code)
      }
    }
    // Nor does an organization's role work for the whole app.
    const { body: session } = await call("/auth/session", { as: adminCookie })
    const assigned = await call("/auth/roles/assignments", {
      method: "POST",
      body: { userId: session.data.user.id, roleId: roles.manager },
      as: adminCookie,
    })
    assert.equal(assigned.body.error.code, "ROLE_NOT_FOUND")
    const key = await call("/auth/api-keys", {
      method: "POST",
      body: { name: "robot", roleIds: [roles.manager] },
      as: adminCookie,
    })
    assert.equal(key.body.error.code, "ROLE_NOT_FOUND")
  } finally {
    await team.close()
  }
})

test("a role in an organization grants only what its editor has there", async () => {
  const team = await startTeam()
  try {
    const { owner, org, roles } = team
    const acme = api(team, { as: owner, org })
    const members = "organizations:members.manage"
    const rename = "organizations:organization.manage"

    const { body } = await acme.permissions()
    const names = body.data.map(({ name }: any) => name)
    assert.ok(names.includes(manageRoles))
    assert.ok(body.data.every(({ scope }: any) => scope === "tenant"))
    assert.ok(body.data.every(({ grantable }: any) => grantable))
    const appWide = await acme.grant(roles.viewer, ["auth:users.list"])
    assert.equal(appWide.code, "ROLE_NOT_ALLOWED")
    const unknown = await acme.grant(roles.viewer, ["nothing:here"])
    assert.equal(unknown.code, "UNKNOWN_PERMISSION")

    // Someone who manages roles can't use that to raise their own access.
    const editor = await team.createOwnRole("editor", [manageRoles, members])
    const as = await team.join("editor", editor)
    const theirs = api(team, { as, org })
    const offered = (await theirs.permissions()).body.data
    assert.deepEqual(
      offered
        .filter(({ grantable }: any) => grantable)
        .map(({ name }: any) => name)
        .sort(),
      [manageRoles, members].sort()
    )
    const raised = await theirs.grant(editor, [manageRoles, members, rename])
    assert.equal(raised.code, "ROLE_NOT_ALLOWED")
    const made = (await theirs.create("mine")).body.data.id
    assert.equal((await theirs.grant(made, [rename])).code, "ROLE_NOT_ALLOWED")
    assert.equal((await theirs.grant(made, [members])).status, 200)

    // Nor change a role that grants more than theirs, or the owner role.
    assert.equal(
      (await theirs.grant(roles.renamer, [])).code,
      "ROLE_NOT_ALLOWED"
    )
    assert.equal(
      (await theirs.rename(roles.renamer, "x")).code,
      "ROLE_NOT_ALLOWED"
    )
    assert.equal((await theirs.remove(roles.renamer)).status, 403)
    for (const caller of [theirs, acme]) {
      const refused = await caller.grant(ownerRole, [members])
      assert.equal(refused.code, "ROLE_PROTECTED")
      assert.equal((await caller.rename(ownerRole, "x")).code, "ROLE_PROTECTED")
      assert.equal((await caller.remove(ownerRole)).status, 403)
    }
    assert.equal((await acme.grants(ownerRole)).status, 200)

    // Without the permission, nobody lists or makes roles.
    const manager = api(team, { as: team.manager, org })
    assert.equal((await manager.create("x")).status, 403)
    assert.equal((await manager.grants(ownerRole)).status, 403)
  } finally {
    await team.close()
  }
})

test("running the app gives no say over an organization's roles", async () => {
  const team = await startTeam()
  try {
    const { adminCookie, owner, org, roles } = team
    const outside = api(team, { as: adminCookie, org })
    assert.equal((await outside.create("x")).code, "TENANT_NOT_FOUND")

    // Even as a member there, their app-wide permissions add nothing.
    const { body } = await team.invite(owner, roles.viewer)
    await team.call("/organizations/invites/accept", {
      method: "POST",
      body: { token: body.data.token },
      as: adminCookie,
    })
    assert.equal((await outside.create("x")).status, 403)
    assert.equal((await outside.grant(roles.viewer, [])).status, 403)
  } finally {
    await team.close()
  }
})

test("changing or removing a role reaches everyone who holds it at once", async () => {
  const team = await startTeam()
  try {
    const { owner, manager, org, roles } = team
    const acme = api(team, { as: owner, org })
    const invited = async () =>
      (await team.invite(manager, roles.viewer)).status
    assert.equal(await invited(), 200)
    await acme.grant(roles.manager, [])
    assert.equal(await invited(), 403)
    await acme.grant(roles.manager, ["organizations:members.manage"])
    assert.equal(await invited(), 200)
    await acme.remove(roles.manager)
    assert.equal(await invited(), 403)
    // The owner can still give them another role, or remove them.
    const changed = await team.changeRole(owner, "manager", roles.viewer)
    assert.equal(changed.status, 200)
    assert.equal((await team.remove(owner, "manager")).status, 200)
  } finally {
    await team.close()
  }
})
