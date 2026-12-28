// Whoever runs the app manages organizations from outside. What is inside one
// belongs to its members and its own API keys, whatever roles or keys anyone
// holds app-wide.
import assert from "node:assert/strict"
import { test } from "node:test"

import { startTeam } from "./support/team.ts"

type Team = Awaited<ReturnType<typeof startTeam>>

const names = ({ body }: { body: any }) =>
  body.data.map(({ name }: { name: string }) => name)

/** An API key that holds system_admin, the most any key can have. */
async function createAdminKey({ call, adminCookie }: Team) {
  const { body } = await call("/auth/api-keys", {
    method: "POST",
    body: { name: "robot", roleIds: ["rol_system_admin-built-in"] },
    as: adminCookie,
  })
  return `Bearer ${body.data.key}`
}

test("system_admin and its keys open no organization", async () => {
  const team = await startTeam()
  try {
    const { call, adminCookie, org } = team
    const key = await createAdminKey(team)
    for (const caller of [{ as: adminCookie }, { bearer: key }]) {
      for (const [method, path, body] of [
        ["GET", "/current"],
        ["PATCH", "/current", { name: "Taken" }],
        ["DELETE", "/current"],
        ["GET", "/current/members"],
        ["GET", "/current/invites"],
        ["POST", "/current/invites", { roleId: team.roles.viewer }],
      ] as const) {
        const options = { method, body, org, ...caller }
        const { status, body: answer } = await call(
          `/organizations${path}`,
          options
        )
        assert.deepEqual(
          [status, answer.error?.code],
          [404, "TENANT_NOT_FOUND"],
          `${method} ${path}`
        )
      }
    }
    // One that doesn't exist reads the same.
    const missing = await call("/organizations/current", {
      as: adminCookie,
      org: "org_missing",
    })
    assert.equal(missing.body.error.code, "TENANT_NOT_FOUND")
  } finally {
    await team.close()
  }
})

test("an admin who joins an organization can do there only what its role says", async () => {
  const team = await startTeam()
  try {
    const { call, adminCookie: as, org, owner, roles } = team
    const { body } = await team.invite(owner, roles.viewer)
    const joined = await call("/organizations/invites/accept", {
      method: "POST",
      body: { token: body.data.token },
      as,
    })
    assert.equal(joined.body.data.roleId, roles.viewer)
    const members = await call("/organizations/current/members", { as, org })
    assert.equal(members.status, 200)
    const renamed = await call("/organizations/current", {
      method: "PATCH",
      body: { name: "Taken" },
      as,
      org,
    })
    assert.equal(renamed.status, 403)
    assert.equal((await team.invite(as, roles.viewer)).status, 403)
    // Nor can they give a role there with more access than their own.
    const choices = await call("/auth/roles/choices", { as, org })
    assert.deepEqual(names(choices), ["viewer"])
  } finally {
    await team.close()
  }
})

test("whoever runs the app manages organizations from outside", async () => {
  const team = await startTeam()
  try {
    const { call, adminCookie, org, owner } = team
    const key = await createAdminKey(team)
    const all = await call("/organizations/all", { as: adminCookie })
    assert.deepEqual(
      all.body.data.map(({ name, hasOwner }: any) => [name, hasOwner]),
      [
        ["Acme", true],
        ["Default organization", false],
      ]
    )
    const found = await call("/organizations/all?search=CME", { bearer: key })
    assert.deepEqual(names(found), ["Acme"])

    const path = `/organizations/all/${org}`
    const renamed = await call(path, {
      method: "PATCH",
      body: { name: "Acme Inc" },
      bearer: key,
    })
    assert.equal(renamed.status, 200)
    const { body } = await call(path, { as: adminCookie })
    // Nothing about its members, or a role they hold.
    assert.deepEqual(Object.keys(body.data).sort(), [
      "createdAt",
      "hasOwner",
      "id",
      "logo",
      "name",
      "slug",
    ])
    assert.equal(body.data.name, "Acme Inc")

    // Owning an organization gives none of this, inside it or out.
    for (const inside of [undefined, org]) {
      for (const [method, route] of [
        ["GET", "/organizations/all"],
        ["GET", path],
        ["DELETE", path],
      ]) {
        const { status } = await call(route, { method, as: owner, org: inside })
        assert.equal(status, 403, `${method} ${route}`)
      }
    }

    const remove = () => call(path, { method: "DELETE", as: adminCookie })
    assert.equal((await remove()).status, 200)
    assert.equal((await remove()).body.error.code, "ORGANIZATION_NOT_FOUND")
    const gone = await call("/organizations/current", { as: owner, org })
    assert.equal(gone.status, 404)
  } finally {
    await team.close()
  }
})
