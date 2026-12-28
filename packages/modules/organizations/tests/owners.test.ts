import assert from "node:assert/strict"
import { test } from "node:test"

import { startApp } from "./support/app.ts"
import { ownerRole, startTeam } from "./support/team.ts"

type App = Awaited<ReturnType<typeof startApp>>

const createPermission = "organizations:organizations.create"

/** Signs up someone who holds these permissions app-wide. */
async function signUpStaff(app: App, name: string, permissions: string[]) {
  const as = await app.signUp(`${name}@example.test`, name)
  const session = await app.call("/auth/session", { as })
  const body = {
    userId: session.body.data.user.id as string,
    roleId: await app.createRole(`${name}-role`, permissions),
  }
  const assign = async (path: string) => {
    const options = { method: "POST", body, as: app.adminCookie }
    assert.equal((await app.call(path, options)).status, 200)
  }
  await assign("/auth/roles/assignments")
  return { as, demote: () => assign("/auth/roles/assignments/remove") }
}

const createFor = (app: App, as: string, body: object = { name: "Harbor" }) =>
  app.call("/organizations/all", { method: "POST", body, as })

const accept = (app: App, as: string, token: string) =>
  app.call("/organizations/invites/accept", {
    method: "POST",
    body: { token },
    as,
  })

const preview = (app: App, token: string, as?: string) =>
  app.call("/organizations/invites/preview", {
    method: "POST",
    body: { token },
    as,
  })

async function assertInvalid(app: App, as: string, token: string) {
  for (const { status, body } of [
    await preview(app, token, as),
    await accept(app, as, token),
  ]) {
    assert.deepEqual([status, body.error?.code], [400, "INVALID_INVITE"])
  }
}

test("staff create an organization for someone else, who becomes its first owner", async () => {
  const team = await startTeam()
  try {
    // The permission alone is enough, so nobody needs full access for it.
    const { as: staff } = await signUpStaff(team, "sales", [createPermission])
    const created = await createFor(team, staff, {
      name: "Harbor Coffee",
      slug: "harbor",
    })
    assert.equal(created.status, 200)
    const { organization, ownerInvite } = created.body.data
    assert.equal(organization.slug, "harbor")
    assert.equal(organization.roleId, null)
    assert.equal(ownerInvite.roleId, ownerRole)

    // Creating it opens nothing for whoever did.
    const mine = await team.call("/organizations", { as: staff })
    assert.deepEqual(mine.body.data, [])
    const org: string = organization.id
    const opened = await team.call("/organizations/current", { as: staff, org })
    assert.equal(opened.body.error.code, "TENANT_NOT_FOUND")

    // The invite says what it's for, even to someone without an account.
    const shown = await preview(team, ownerInvite.token)
    assert.equal(shown.status, 200)
    assert.deepEqual(shown.body.data, {
      organization: { slug: "harbor", name: "Harbor Coffee", logo: null },
      asOwner: true,
      expiresAt: ownerInvite.expiresAt,
    })

    const maria = await team.signUp("maria@example.test", "Maria")
    const joined = await accept(team, maria, ownerInvite.token)
    assert.equal(joined.status, 200)
    assert.equal(joined.body.data.roleId, ownerRole)
    // Full access, inside this organization only.
    const renamed = await team.call("/organizations/current", {
      method: "PATCH",
      body: { name: "Harbor" },
      as: maria,
      org,
    })
    assert.equal(renamed.status, 200)
    const invited = await team.call("/organizations/current/invites", {
      method: "POST",
      body: { roleId: ownerRole },
      as: maria,
      org,
    })
    assert.equal(invited.status, 200)
    assert.equal((await createFor(team, maria)).status, 403)
    assert.equal(
      (await team.call("/organizations/current", { as: maria, org: team.org }))
        .status,
      404
    )
    await assertInvalid(team, maria, ownerInvite.token)
  } finally {
    await team.close()
  }
})

test("the first owner's invite stops working once its creator can't make one", async () => {
  const team = await startTeam()
  try {
    const staff = await signUpStaff(team, "sales", [createPermission])
    const { body } = await createFor(team, staff.as)
    await staff.demote()
    const guest = await team.signUp("guest@example.test", "Guest")
    await assertInvalid(team, guest, body.data.ownerInvite.token)
  } finally {
    await team.close()
  }
})

test("a new owner invite replaces the one before, until someone owns it", async () => {
  const team = await startTeam()
  try {
    const { as: staff } = await signUpStaff(team, "sales", [createPermission])
    const { body } = await createFor(team, staff)
    const org: string = body.data.organization.id
    const renew = (id: string) =>
      team.call(`/organizations/all/owner-invites/${id}`, {
        method: "POST",
        as: staff,
      })
    const renewed = await renew(org)
    assert.equal(renewed.status, 200)
    const maria = await team.signUp("maria@example.test", "Maria")
    await assertInvalid(team, maria, body.data.ownerInvite.token)
    const joined = await accept(team, maria, renewed.body.data.token)
    assert.equal(joined.body.data.roleId, ownerRole)

    // From here on only its owner lets people in. The default organization
    // holds a single-tenant app's data, so it's only ever adopted.
    for (const [id, code] of [
      [org, "OWNER_INVITE_UNAVAILABLE"],
      [team.org, "OWNER_INVITE_UNAVAILABLE"],
      ["default", "NOT_ADOPTED"],
    ]) {
      const { status, body } = await renew(id)
      assert.deepEqual([status, body.error?.code], [409, code], id)
    }
    assert.equal((await renew("org_missing")).status, 404)
  } finally {
    await team.close()
  }
})

test("creating organizations opens no way into existing ones", async () => {
  const team = await startTeam()
  try {
    const { as: staff } = await signUpStaff(team, "support", [
      createPermission,
      "organizations:organizations.read",
      "organizations:members.manage",
    ])
    const { body } = await createFor(team, staff)
    // One with an owner, one without, and the one with a single-tenant app's data.
    for (const org of [team.org, body.data.organization.id, "default"]) {
      const refused = await team.call("/organizations/current/invites", {
        method: "POST",
        body: { roleId: ownerRole },
        as: staff,
        org,
      })
      assert.deepEqual(
        [refused.status, refused.body.error?.code],
        [404, "TENANT_NOT_FOUND"],
        org
      )
    }
  } finally {
    await team.close()
  }
})

test("programs create organizations for people, never for themselves", async () => {
  const app = await startApp({ allowCreate: false })
  try {
    const roleId = await app.createRole("provisioning", [createPermission])
    const { body } = await app.call("/auth/api-keys", {
      method: "POST",
      body: { name: "crm", roleIds: [roleId] },
      as: app.adminCookie,
    })
    const bearer = `Bearer ${body.data.key}`
    const rules = await app.call("/organizations/rules", { bearer })
    assert.deepEqual(rules.body.data, {
      ownerRoleId: ownerRole,
      canCreate: false,
      canCreateForOthers: true,
    })
    const own = await app.call("/organizations", {
      method: "POST",
      body: { name: "Robots" },
      bearer,
    })
    assert.equal(own.body.error.code, "SIGN_IN_REQUIRED")

    const byKey = await app.call("/organizations/all", {
      method: "POST",
      body: { name: "Harbor" },
      bearer,
    })
    const byCode = await app
      .asSystem()
      .createOrganizationForOwner({ name: "Pier" })
    for (const [name, token] of [
      ["Harbor", byKey.body.data.ownerInvite.token],
      ["Pier", byCode.data.ownerInvite.token],
    ]) {
      const as = await app.signUp(`${name}@example.test`, name)
      const joined = await accept(app, as, token)
      assert.equal(joined.body.data?.name, name)
      assert.equal(joined.body.data.roleId, ownerRole)
    }
  } finally {
    await app.close()
  }
})

test("an app decides who creates organizations, and says so", async () => {
  const app = await startApp({ allowCreate: false })
  try {
    const { as: staff } = await signUpStaff(app, "sales", [createPermission])
    const carol = await app.signUp("carol@example.test", "Carol")
    const rules = async (as: string) => {
      const { body } = await app.call("/organizations/rules", { as })
      return [body.data.canCreate, body.data.canCreateForOthers]
    }
    const create = (as: string) =>
      app.call("/organizations", { method: "POST", body: { name: "New" }, as })

    assert.deepEqual(await rules(carol), [false, false])
    const refused = await create(carol)
    assert.deepEqual(
      [refused.status, refused.body.error.code],
      [403, "CREATE_DISABLED"]
    )
    assert.equal((await createFor(app, carol)).status, 403)

    assert.deepEqual(await rules(staff), [true, true])
    const own = await create(staff)
    assert.equal(own.status, 201)
    assert.equal(own.body.data.roleId, ownerRole)
  } finally {
    await app.close()
  }

  const open = await startTeam()
  try {
    const { body } = await open.call("/organizations/rules", { as: open.owner })
    // Owning an organization says nothing about others.
    assert.equal(body.data.canCreate, true)
    assert.equal(body.data.canCreateForOthers, false)
    const inside = await open.call("/organizations/all", {
      method: "POST",
      body: { name: "New" },
      as: open.owner,
      org: open.org,
    })
    assert.equal(inside.status, 403)
  } finally {
    await open.close()
  }
})
