import assert from "node:assert/strict"
import { test } from "node:test"

import { on } from "@def9/core"
import organizations from "@def9/organizations"

import { startApp } from "./support/app.ts"

const ownerRole = "rol_system_admin-built-in"

test("people create organizations, invite others and hold roles inside each one", async () => {
  const app = await startApp()
  try {
    const { call } = app
    const alice = await app.signUp("alice@example.test", "Alice")
    const bob = await app.signUp("bob@example.test", "Bob")

    // A new organization always gets an empty tenant.
    const acme = await call("/organizations", {
      method: "POST",
      body: { name: "Acme" },
      as: alice,
    })
    assert.equal(acme.status, 201)
    const acmeId: string = acme.body.data.id
    assert.match(acmeId, /^org_/)
    assert.equal(acme.body.data.roleId, ownerRole)
    const beta = await call("/organizations", {
      method: "POST",
      body: { name: "Beta" },
      as: alice,
    })
    assert.match(beta.body.data.id, /^org_/)
    const mine = await call("/organizations", { as: alice })
    assert.deepEqual(
      mine.body.data.map(({ name }: { name: string }) => name),
      ["Acme", "Beta"]
    )
    assert.deepEqual((await call("/organizations", { as: bob })).body.data, [])

    // Acting in an organization needs the header, and membership.
    const current = "/organizations/current"
    assert.equal(
      (await call(current, { as: alice })).body.error.code,
      "TENANT_REQUIRED"
    )
    const stranger = await call(current, { as: bob, org: acmeId })
    assert.equal(stranger.status, 404)
    assert.equal(stranger.body.error.code, "TENANT_NOT_FOUND")

    // A role with no permissions, for people who only look.
    const viewer = await call("/auth/roles", {
      method: "POST",
      body: { name: "viewer" },
      as: app.adminCookie,
    })
    assert.equal(viewer.status, 201)
    const viewerRole: string = viewer.body.data.id

    const invite = await call("/organizations/current/invites", {
      method: "POST",
      body: { roleId: viewerRole },
      as: alice,
      org: acmeId,
    })
    assert.equal(invite.status, 200)
    const { token } = invite.body.data
    const listed = await call("/organizations/current/invites", {
      as: alice,
      org: acmeId,
    })
    assert.equal(listed.body.data.length, 1)
    assert.equal(listed.body.data[0].token, undefined)

    const joined = await call("/organizations/invites/accept", {
      method: "POST",
      body: { token },
      as: bob,
    })
    assert.equal(joined.status, 200)
    assert.deepEqual(
      { id: joined.body.data.id, roleId: joined.body.data.roleId },
      { id: acmeId, roleId: viewerRole }
    )
    const again = await call("/organizations/invites/accept", {
      method: "POST",
      body: { token },
      as: bob,
    })
    assert.equal(again.body.error.code, "INVALID_INVITE")

    const members = await call("/organizations/current/members", {
      as: bob,
      org: acmeId,
    })
    assert.deepEqual(
      members.body.data.map(
        ({ email, name, roleId }: Record<string, string>) => ({
          email,
          name,
          roleId,
        })
      ),
      [
        { email: "alice@example.test", name: "Alice", roleId: ownerRole },
        { email: "bob@example.test", name: "Bob", roleId: viewerRole },
      ]
    )
    const bobId: string = members.body.data[1].id

    // A viewer can look but not manage.
    const denied = await call("/organizations/current/invites", {
      method: "POST",
      body: { roleId: viewerRole },
      as: bob,
      org: acmeId,
    })
    assert.equal(denied.status, 403)
    // Bob isn't in Beta at all.
    assert.equal(
      (await call(current, { as: bob, org: beta.body.data.id })).status,
      404
    )

    // An organization keeps a member with the owner role.
    const lastOwner = await call("/organizations/current/leave", {
      method: "POST",
      as: alice,
      org: acmeId,
    })
    assert.equal(lastOwner.body.error.code, "LAST_OWNER")
    const promoted = await call(`/organizations/current/members/${bobId}`, {
      method: "PATCH",
      body: { roleId: ownerRole },
      as: alice,
      org: acmeId,
    })
    assert.equal(promoted.body.data.roleId, ownerRole)
    const left = await call("/organizations/current/leave", {
      method: "POST",
      as: alice,
      org: acmeId,
    })
    assert.equal(left.status, 200)
    assert.equal((await call(current, { as: alice, org: acmeId })).status, 404)

    // The owner role grants everything, but only inside the organization.
    const renamed = await call(current, {
      method: "PATCH",
      body: { name: "Acme Inc" },
      as: bob,
      org: acmeId,
    })
    assert.equal(renamed.body.data.name, "Acme Inc")
    assert.equal((await call("/auth/roles", { as: bob })).status, 403)
    assert.equal(
      (await call("/auth/roles", { as: bob, org: acmeId })).status,
      403
    )

    const removed = await call(current, {
      method: "DELETE",
      as: alice,
      org: beta.body.data.id,
    })
    assert.equal(removed.status, 200)
    assert.deepEqual(
      (await call("/organizations", { as: alice })).body.data,
      []
    )
  } finally {
    await app.close()
  }
})

test("an app can keep people from creating organizations", async () => {
  const app = await startApp({ allowCreate: false })
  try {
    const carol = await app.signUp("carol@example.test", "Carol")
    const refused = await app.call("/organizations", {
      method: "POST",
      body: { name: "Nope" },
      as: carol,
    })
    assert.equal(refused.status, 403)
    assert.equal(refused.body.error.code, "CREATE_DISABLED")
  } finally {
    await app.close()
  }
})

test("the app hears once that an organization is gone", async () => {
  const heard: unknown[] = []
  const app = await startApp({}, [
    on(organizations.contract.events.organizationRemoved, {
      name: "clearUp",
      run: async (payload) => {
        heard.push(payload)
      },
    }),
  ])
  try {
    const alice = await app.signUp("alice@example.test", "Alice")
    const { body } = await app.call("/organizations", {
      method: "POST",
      body: { name: "Acme" },
      as: alice,
    })
    const org: string = body.data.id
    const remove = () =>
      app.call("/organizations/current", { method: "DELETE", as: alice, org })
    const [first] = await Promise.all([remove(), remove()])
    assert.equal(first.status, 200)
    await app.runJobs()
    assert.deepEqual(heard, [{ id: org, name: "Acme" }])
  } finally {
    await app.close()
  }
})

test("staff open any organization with their own roles, and only they can list every one", async () => {
  const app = await startApp()
  try {
    const dana = await app.signUp("dana@example.test", "Dana")
    const created = await app.call("/organizations", {
      method: "POST",
      body: { name: "Delta" },
      as: dana,
    })
    const delta: string = created.body.data.id

    // The first admin holds system_admin app-wide, which can open any.
    const opened = await app.call("/organizations/current", {
      as: app.adminCookie,
      org: delta,
    })
    assert.equal(opened.status, 200)
    assert.equal(opened.body.data.roleId, null)
    const members = await app.call("/organizations/current/members", {
      as: app.adminCookie,
      org: delta,
    })
    assert.equal(members.body.data.length, 1)
    // Opening one that doesn't exist reads the same as for anyone else.
    const missing = await app.call("/organizations/current", {
      as: app.adminCookie,
      org: "org_missing",
    })
    assert.equal(missing.body.error.code, "TENANT_NOT_FOUND")

    const all = await app.call("/organizations/all", { as: app.adminCookie })
    assert.deepEqual(
      all.body.data.map(({ name }: { name: string }) => name),
      ["Default organization", "Delta"]
    )
    const found = await app.call("/organizations/all?search=ELT", {
      as: app.adminCookie,
    })
    assert.deepEqual(
      found.body.data.map(({ name }: { name: string }) => name),
      ["Delta"]
    )
    // Owning an organization doesn't make someone staff.
    assert.equal(
      (await app.call("/organizations/all", { as: dana })).status,
      403
    )
    assert.equal(
      (await app.call("/organizations/all", { as: dana, org: delta })).status,
      403
    )
  } finally {
    await app.close()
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
