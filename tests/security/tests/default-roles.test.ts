// The built-in roles that everyone has: public, and authenticated.
import assert from "node:assert/strict"
import { test } from "node:test"

import { z } from "zod"

import { password, startServer, type Server } from "./support/app.ts"
import { base, startOrganization } from "./support/organization.ts"

const publicRole = "rol_for_everyone-built-in"
const authenticatedRole = "rol_all_accounts-built-in"
const adminRole = "rol_system_admin-built-in"
const roles = "/api/v1/auth/roles"
const me = "/api/v1/users/me"
const board = "/api/v1/notes/board"
const archive = "/api/v1/notes/archive"

type Headers = Record<string, string>

const setGrants = (server: Server, role: string, permissions: string[]) =>
  server.call("PUT", `${roles}/permissions/${role}`, {
    headers: server.admin.session,
    body: { permissions },
  })

const status = async (server: Server, path: string, headers: Headers = {}) =>
  (await server.call("GET", path, { headers })).status

const rolesIn = (data: unknown) =>
  z.object({ roles: z.array(z.string()) }).parse(data).roles

test("the public role opens a marked permission to everyone, and closes it again", async (t) => {
  const server = await startServer(t)
  const user = await server.signUp("user")
  const key = await server.createKey("bare")
  const callers: [string, Headers, number][] = [
    ["a visitor", {}, 401],
    ["a user", user.session, 403],
    ["a key", key.bearer, 403],
  ]
  const all = async (expected: (refused: number) => number) => {
    for (const [caller, headers, refused] of callers) {
      assert.equal(
        await status(server, board, headers),
        expected(refused),
        caller
      )
    }
  }
  await all((refused) => refused)
  assert.equal(
    (await setGrants(server, publicRole, ["notes:board"])).status,
    200
  )
  await all(() => 200)
  // Nothing else opened with it.
  assert.equal(await status(server, archive), 401)
  await setGrants(server, publicRole, [])
  await all((refused) => refused)
})

test("the authenticated role reaches people at once, but no key or visitor", async (t) => {
  const server = await startServer(t)
  const early = await server.signUp("early")
  const key = await server.createKey("bare")
  await setGrants(server, authenticatedRole, ["notes:archive.list"])
  const late = await server.signUp("late")
  assert.equal(await status(server, archive, early.session), 200)
  assert.equal(await status(server, archive, late.session), 200)
  assert.equal(await status(server, archive, late.basic), 200)
  assert.equal(await status(server, archive, key.bearer), 403)
  assert.equal(await status(server, archive), 401)
})

test("neither role can manage access, or be renamed, removed or given", async (t) => {
  const server = await startServer(t)
  const headers = server.admin.session
  const user = await server.signUp("user")
  const refused = async (method: string, path: string, body?: object) => {
    const response = await server.call(method, path, { headers, body })
    assert.equal(response.status, 403, `${method} ${path}`)
    return response.code
  }
  for (const role of [publicRole, authenticatedRole]) {
    for (const permission of [
      "auth:roles.manage",
      "auth:users.list",
      "auth:apiKeys.manage",
    ]) {
      const { status, code } = await setGrants(server, role, [permission])
      assert.deepEqual([status, code], [403, "ROLE_PROTECTED"], permission)
    }
    const given = { userId: user.id, roleId: role }
    assert.equal(
      await refused("PATCH", `${roles}/${role}`, { name: "x" }),
      "ROLE_PROTECTED"
    )
    await refused("DELETE", `${roles}/${role}`)
    assert.equal(
      await refused("POST", `${roles}/assignments`, given),
      "ROLE_PROTECTED"
    )
    assert.equal(
      await refused("POST", `${roles}/assignments/remove`, given),
      "ROLE_PROTECTED"
    )
    assert.equal(
      await refused("POST", "/api/v1/auth/api-keys", {
        name: "wide",
        roleIds: [role],
      }),
      "ROLE_NOT_ALLOWED"
    )
  }
  // Only what a module marked may open to visitors.
  const unmarked = await setGrants(server, publicRole, ["notes:archive.list"])
  assert.equal(unmarked.code, "ROLE_PROTECTED")
  assert.equal(await status(server, archive), 401)
})

test("neither role reaches into an organization", async (t) => {
  const { server, owner, inside, join } = await startOrganization(t)
  const member = await join("member", [])
  const stranger = await server.signUp("stranger")
  const manage = "organizations:members.manage"
  assert.equal(
    (await setGrants(server, authenticatedRole, [manage])).status,
    200
  )
  // Joining with an invite makes an ordinary account, which has the role too.
  const { data: session } = await server.must("GET", "/api/v1/auth/session", {
    headers: member.session,
  })
  assert.deepEqual(rolesIn(session), ["authenticated"])
  const invites = `${base}/current/invites`
  assert.equal(await status(server, invites, member.headers), 403)
  assert.equal(await status(server, invites, inside(stranger.session)), 404)
  assert.equal(await status(server, invites, inside({})), 401)

  // An organization neither sees them nor can give them to a member.
  const headers = inside(owner.session)
  for (const path of [roles, `${roles}/choices`]) {
    const { text } = await server.must("GET", path, { headers })
    assert.match(text, /member-role/)
    assert.doesNotMatch(text, /for_everyone|all_accounts/, path)
  }
  for (const roleId of [publicRole, authenticatedRole]) {
    const invite = await server.call("POST", invites, {
      headers,
      body: { roleId },
    })
    assert.equal(invite.status, 403)
  }
})

test("everyone has their own account, and nobody else's", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  const read = async (headers: Headers) =>
    z
      .object({ id: z.string(), name: z.string().nullable() })
      .parse((await server.must("GET", me, { headers })).data)

  assert.deepEqual(await read(eve.session), { id: eve.id, name: null })
  // Naming someone else changes nothing, since the route takes no ID.
  for (const extra of [
    { id: ada.id },
    { email: "x@example.test" },
    { roles: [adminRole] },
    { passwordHash: "planted" },
  ]) {
    const { status } = await server.call("PATCH", me, {
      headers: eve.session,
      body: { name: "Mallory", ...extra },
    })
    assert.equal(status, 400)
  }
  await server.must("PATCH", me, {
    headers: eve.session,
    body: { name: "  Eve " },
  })
  assert.equal((await read(eve.session)).name, "Eve")
  assert.equal((await read(ada.session)).name, null)
  await server.must("PATCH", me, { headers: eve.session, body: { name: null } })
  assert.equal((await read(eve.session)).name, null)
})

test("every account lists the authenticated role, however it was made", async (t) => {
  const server = await startServer(t)
  const session = async (headers: Headers) =>
    rolesIn(
      (await server.must("GET", "/api/v1/auth/session", { headers })).data
    )

  assert.deepEqual(await session(server.admin.session), [
    "authenticated",
    "system_admin",
  ])
  const signedUp = await server.must("POST", "/api/v1/auth/sign-up", {
    body: { email: "new@example.test", password },
  })
  assert.deepEqual(rolesIn(signedUp.data), ["authenticated"])
  const editor = await server.signUpWith("editor", [])
  assert.deepEqual(await session(editor.session), [
    "authenticated",
    "editor-role",
  ])
  const { data } = await server.must(
    "GET",
    `${roles}/assignments/${editor.id}`,
    { headers: server.admin.session }
  )
  assert.deepEqual(
    z.array(z.object({ id: z.string() })).parse(data)[0].id,
    authenticatedRole
  )
})
