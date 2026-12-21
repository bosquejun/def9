// OWASP API1:2023 and API5:2023, access inside and between organizations.
import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import { z } from "zod"

import { startServer } from "./support/app.ts"

const base = "/api/v1/organizations"
const ownerRole = "rol_system_admin-built-in"
const manageMembers = "organizations:members.manage"
const manageOrganization = "organizations:organization.manage"

/**
 * Who may call each route: "signed-in", "member", or the permission it needs,
 * held app-wide or, for routes under /current, inside the organization.
 * Written by hand, so a new route fails until someone decides.
 */
const access: Record<string, string> = {
  [`GET ${base}`]: "signed-in",
  [`POST ${base}`]: "signed-in",
  [`POST ${base}/default/adopt`]: "organizations:organizations.adopt",
  [`GET ${base}/all`]: "organizations:organizations.enter",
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

const idSchema = z.object({ id: z.string() })
const tokenSchema = z.object({ token: z.string() })

async function startOrganization(t: TestContext) {
  const server = await startServer(t, { tenants: true, limits: false })
  const owner = await server.signUp("owner")
  const { data } = await server.must("POST", base, {
    headers: owner.session,
    body: { name: "Acme" },
  })
  const { id } = idSchema.parse(data)
  const inside = (headers: Record<string, string>) => ({
    ...headers,
    "def9-tenant": id,
  })

  /** Signs someone up who joins with a role granting these permissions. */
  async function join(name: string, permissions: readonly string[] | "owner") {
    const roleId =
      permissions === "owner"
        ? ownerRole
        : await server.createRole(`${name}-role`, permissions)
    const person = await server.signUp(name)
    const invite = await server.must("POST", `${base}/current/invites`, {
      headers: inside(owner.session),
      body: { roleId },
    })
    await server.must("POST", `${base}/invites/accept`, {
      headers: person.session,
      body: { token: tokenSchema.parse(invite.data).token },
    })
    return { ...person, roleId, headers: inside(person.session) }
  }

  /** Calls every route with empty input, which access is checked before. */
  async function outcomes(headers: Record<string, string>) {
    const actual: Record<string, string> = {}
    for (const route of Object.keys(access)) {
      const [method, path] = route.split(" ")
      const { status, code } = await server.call(
        method,
        path.replace("{id}", "missing"),
        { headers, body: method === "GET" ? undefined : {} }
      )
      actual[route] =
        status === 401
          ? "unauthenticated"
          : status === 403
            ? "forbidden"
            : code === "TENANT_NOT_FOUND"
              ? "no tenant"
              : status >= 500
                ? "crashed"
                : "allowed"
    }
    return actual
  }

  return { server, owner, inside, join, outcomes }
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
    await outcomes(inside({})),
    expected(() => "unauthenticated")
  )
  const stranger = await server.signUp("stranger")
  assert.deepEqual(
    await outcomes(inside(stranger.session)),
    expected((needs, route) => {
      if (route.includes("/current")) return "no tenant"
      return needs === "signed-in" ? "allowed" : "forbidden"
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
      await outcomes(headers),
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
