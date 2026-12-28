// OWASP API1:2023 and API5:2023, access inside and between organizations.
import assert from "node:assert/strict"
import { test } from "node:test"

import { z } from "zod"

import { startServer } from "./support/app.ts"
import {
  base,
  ownerRole,
  startOrganization,
  tokenSchema,
} from "./support/organization.ts"

const manageMembers = "organizations:members.manage"
const manageOrganization = "organizations:organization.manage"

/**
 * Who may call each route: "public", "signed-in", "member", or the permission
 * it needs, held app-wide or, for routes under /current, inside the
 * organization. Written by hand, so a new route fails until someone decides.
 */
const access: Record<string, string> = {
  [`GET ${base}`]: "signed-in",
  [`POST ${base}`]: "signed-in",
  [`POST ${base}/default/adopt`]: "organizations:organizations.adopt",
  [`GET ${base}/all`]: "organizations:organizations.read",
  [`GET ${base}/default`]: "organizations:organizations.read",
  [`POST ${base}/all`]: "organizations:organizations.create",
  [`GET ${base}/all/{id}`]: "organizations:organizations.read",
  [`PATCH ${base}/all/{id}`]: "organizations:organizations.update",
  [`DELETE ${base}/all/{id}`]: "organizations:organizations.remove",
  [`POST ${base}/all/owner-invites/{id}`]: "organizations:organizations.create",
  [`GET ${base}/rules`]: "signed-in",
  // An organization's sign-in page shows its name and logo.
  [`GET ${base}/brands/{id}`]: "public",
  // Whoever got an invite may have no account yet.
  [`POST ${base}/invites/preview`]: "public",
  [`POST ${base}/invites/accept`]: "signed-in",
  [`GET ${base}/current`]: "member",
  [`PATCH ${base}/current`]: manageOrganization,
  [`GET ${base}/current/members`]: "member",
  [`PATCH ${base}/current/members/{id}`]: manageMembers,
  [`DELETE ${base}/current/members/{id}`]: manageMembers,
  [`GET ${base}/current/invites`]: manageMembers,
  [`POST ${base}/current/invites`]: manageMembers,
  [`DELETE ${base}/current/invites/{id}`]: manageMembers,
  // Last, because they end the membership the other calls use.
  [`POST ${base}/current/leave`]: "member",
  [`DELETE ${base}/current`]: manageOrganization,
}

function expected(decide: (needs: string, route: string) => string) {
  return Object.fromEntries(
    Object.entries(access).map(([route, needs]) => [
      route,
      decide(needs, route),
    ])
  )
}

test("every organization route has a decided access level", async (t) => {
  const { server } = await startOrganization(t)
  assert.deepEqual(
    server.reference.routes
      .map(({ name }) => name)
      .filter((name) => name.split(" ")[1].startsWith(base))
      .sort(),
    Object.keys(access).sort()
  )
})

test("anonymous callers and strangers reach nothing in an organization", async (t) => {
  const { server, inside, outcomes } = await startOrganization(t)
  assert.deepEqual(
    await outcomes(access, inside({})),
    expected((needs) => (needs === "public" ? "allowed" : "unauthenticated"))
  )
  const stranger = await server.signUp("stranger")
  assert.deepEqual(
    await outcomes(access, inside(stranger.session)),
    expected((needs, route) => {
      if (route.includes("/current")) return "no tenant"
      return needs.includes(":") ? "forbidden" : "allowed"
    })
  )
})

test("each role held in an organization opens only its own routes", async (t) => {
  const { join, outcomes } = await startOrganization(t)
  const callers: Record<string, string[]> = {
    viewer: [],
    manager: [manageMembers],
    renamer: [manageOrganization],
  }
  for (const [name, permissions] of Object.entries(callers)) {
    const { headers } = await join(name, permissions)
    assert.deepEqual(
      await outcomes(access, headers),
      expected((needs, route) => {
        // They left with the call before this one.
        if (route === `DELETE ${base}/current`) return "no tenant"
        const held = !needs.includes(":") || permissions.includes(needs)
        return held ? "allowed" : "forbidden"
      }),
      `Access of a ${name}`
    )
  }
})

test("full access inside an organization reaches nothing app-wide", async (t) => {
  const { owner, inside, outcomes } = await startOrganization(t)
  const appWide = Object.keys(access).filter((route) =>
    access[route].startsWith("organizations:organizations.")
  )
  assert.equal(appWide.length, 8)
  const routes = Object.fromEntries(appWide.map((route) => [route, true]))
  for (const headers of [owner.session, inside(owner.session)]) {
    assert.deepEqual(
      Object.values(await outcomes(routes, headers)),
      appWide.map(() => "forbidden")
    )
  }
})

test("full access to the app reaches nothing inside an organization", async (t) => {
  const { server, inside, outcomes } = await startOrganization(t)
  const key = await server.createKey("robot", ["rol_system_admin-built-in"])
  const within = Object.keys(access).filter((route) =>
    route.includes("/current")
  )
  const routes = Object.fromEntries(within.map((route) => [route, true]))
  for (const headers of [server.admin.session, key.bearer]) {
    assert.deepEqual(
      Object.values(await outcomes(routes, inside(headers))),
      within.map(() => "no tenant")
    )
  }
})

test("an invite's preview tells a stranger no more than its organization", async (t) => {
  const { server, owner, inside } = await startOrganization(t)
  const invite = await server.must("POST", `${base}/current/invites`, {
    headers: inside(owner.session),
    body: { roleId: ownerRole },
  })
  const preview = (token: string) =>
    server.call("POST", `${base}/invites/preview`, {
      headers: {},
      body: { token },
    })
  const { token } = tokenSchema.parse(invite.data)
  const { status, data } = await preview(token)
  assert.equal(status, 200)
  // No IDs, roles or people, and nothing about who made it.
  assert.deepEqual(Object.keys(z.looseObject({}).parse(data)).sort(), [
    "asOwner",
    "expiresAt",
    "organization",
  ])
  assert.deepEqual(z.looseObject({ organization: z.unknown() }).parse(data), {
    ...z.looseObject({}).parse(data),
    organization: { slug: "acme", name: "Acme", logo: null },
  })
  const guessed = await preview(`${token.slice(0, -1)}!`)
  assert.deepEqual([guessed.status, guessed.code], [400, "INVALID_INVITE"])
})

test("a sign-in page learns an organization's name and logo, and nothing else", async (t) => {
  const { server, owner, id, inside } = await startOrganization(t)
  const seen = { slug: "acme", name: "Acme", logo: null }
  // The same for its owner and in it, so the answer never says who is asking.
  for (const headers of [{}, inside({}), inside(owner.session)]) {
    for (const name of ["acme", id]) {
      const { status, data } = await server.call(
        "GET",
        `${base}/brands/${name}`,
        { headers }
      )
      assert.equal(status, 200)
      assert.deepEqual(data, seen)
    }
  }
})

test("someone who guesses which organizations exist runs out of guesses", async (t) => {
  const server = await startServer(t, { tenants: true })
  const owner = await server.signUp("owner")
  await server.must("POST", base, {
    headers: owner.session,
    body: { name: "Acme" },
  })
  const look = async (name: string) =>
    (await server.call("GET", `${base}/brands/${name}`)).status
  const times = (count: number) => Array.from({ length: count }, (_, i) => i)

  // An office can open its own page as often as it likes.
  for (const _ of times(40)) assert.equal(await look("acme"), 200)
  for (const i of times(30)) assert.equal(await look(`guess-${i}`), 404)
  assert.equal(await look("another-guess"), 429)
  // Answering for a real name would tell it apart from a wrong one.
  assert.equal(await look("acme"), 429)
})

test("a member manager can't raise anyone's access or act on an owner", async (t) => {
  const { server, join, owner } = await startOrganization(t)
  const manager = await join("manager", [manageMembers])
  const viewer = await join("viewer", [])
  await join("second", "owner")
  const { headers } = manager
  const member = (id: string) => `${base}/current/members/${id}`

  const attacks = [
    ["PATCH", member(manager.id), { roleId: ownerRole }],
    ["PATCH", member(viewer.id), { roleId: ownerRole }],
    ["PATCH", member(owner.id), { roleId: viewer.roleId }],
    ["DELETE", member(owner.id), {}],
    ["POST", `${base}/current/invites`, { roleId: ownerRole }],
  ] as const
  for (const [method, path, body] of attacks) {
    const { status, code } = await server.call(method, path, { headers, body })
    assert.deepEqual([status, code], [403, "ROLE_NOT_ALLOWED"], method + path)
  }

  const { data } = await server.must("GET", `${base}/current/members`, {
    headers,
  })
  const roles = z
    .array(z.object({ id: z.string(), roleId: z.string() }))
    .parse(data)
  const roleOf = (id: string) => roles.find((row) => row.id === id)?.roleId
  assert.equal(roleOf(owner.id), ownerRole)
  assert.equal(roleOf(manager.id), manager.roleId)
  assert.equal(roleOf(viewer.id), viewer.roleId)
})

test("someone removed can't return with an invite they made", async (t) => {
  const { server, join, owner, inside } = await startOrganization(t)
  const manager = await join("manager", [manageMembers])
  const invite = await server.must("POST", `${base}/current/invites`, {
    headers: manager.headers,
    body: { roleId: manager.roleId },
  })
  await server.must("DELETE", `${base}/current/members/${manager.id}`, {
    headers: inside(owner.session),
    body: {},
  })
  const { status, code } = await server.call("POST", `${base}/invites/accept`, {
    headers: manager.session,
    body: { token: tokenSchema.parse(invite.data).token },
  })
  assert.deepEqual([status, code], [400, "INVALID_INVITE"])
})

test("an organization's roles are out of everyone else's reach", async (t) => {
  const { server, owner, id, inside, join } = await startOrganization(t)
  const roles = "/api/v1/auth/roles"
  const manager = await join("manager", [manageMembers])
  const { roleId } = manager
  const rival = await server.signUp("rival")
  const made = await server.must("POST", base, {
    headers: rival.session,
    body: { name: "Rival" },
  })
  const rivalId = z.object({ id: z.string() }).parse(made.data).id
  const key = await server.createKey("robot", ["rol_system_admin-built-in"])
  const outsiders = [
    { ...rival.session, "def9-tenant": rivalId },
    server.admin.session,
    key.bearer,
  ]
  const attacks = [
    ["GET", `${roles}/${roleId}`, undefined],
    ["PATCH", `${roles}/${roleId}`, { name: "taken" }],
    ["DELETE", `${roles}/${roleId}`, {}],
    ["GET", `${roles}/permissions/${roleId}`, undefined],
    ["PUT", `${roles}/permissions/${roleId}`, { permissions: [] }],
  ] as const
  for (const headers of outsiders) {
    for (const [method, path, body] of attacks) {
      const { status, text } = await server.call(method, path, {
        headers,
        body,
      })
      assert.equal(status, 404, `${method} ${path}`)
      assert.doesNotMatch(text, /manager-role/)
    }
    for (const path of [roles, `${roles}/choices?ids=${roleId}`]) {
      const { text } = await server.call("GET", path, { headers })
      assert.doesNotMatch(text, /manager-role/)
    }
  }
  // Naming the organization doesn't help someone who isn't in it.
  for (const headers of [rival.session, server.admin.session]) {
    const { code } = await server.call("GET", roles, {
      headers: { ...headers, "def9-tenant": id },
    })
    assert.equal(code, "TENANT_NOT_FOUND")
  }
  // Nor can a member who doesn't manage roles change their own.
  const raised = await server.call("PUT", `${roles}/permissions/${roleId}`, {
    headers: manager.headers,
    body: { permissions: [manageMembers, manageOrganization] },
  })
  assert.equal(raised.status, 403)
  const { data } = await server.must("GET", `${roles}/permissions/${roleId}`, {
    headers: inside(owner.session),
  })
  assert.deepEqual(z.looseObject({}).parse(data).permissions, [manageMembers])
})
