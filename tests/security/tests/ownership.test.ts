// OWASP API1:2023 and API3:2023, broken object and property level authorization.
import assert from "node:assert/strict"
import { test } from "node:test"

import { z } from "zod"

import { password, startServer } from "./support/app.ts"

const rows = z.array(z.looseObject({ id: z.string() }))

test("one user's records don't exist for another", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  const note = await server.createNote(ada.session, "Ada's note")
  const url = `/api/v1/notes/${note}`
  const attack = { headers: eve.session }

  // The answer for a real record must match the one for an unknown ID.
  const unknown = await server.call("GET", "/api/v1/notes/nte_unknown", attack)
  for (const [method, body] of [
    ["GET", undefined],
    ["PATCH", { body: "changed" }],
    ["DELETE", {}],
  ] as const) {
    const response = await server.call(method, url, { ...attack, body })
    assert.equal(response.status, 404, method)
    assert.equal(response.code, unknown.code)
    assert.equal(response.message, unknown.message)
  }
  // Ada sees her note in both lists, so an empty answer for Eve means something.
  for (const path of [`/api/v1/notes/get-many?ids=${note}`, "/api/v1/notes"]) {
    const own = await server.must("GET", path, { headers: ada.session })
    assert.deepEqual(
      rows.parse(own.data).map(({ id }) => id),
      [note]
    )
    assert.deepEqual((await server.must("GET", path, attack)).data, [])
  }

  const kept = await server.must("GET", url, { headers: ada.session })
  assert.equal(
    z.object({ body: z.string() }).parse(kept.data).body,
    "Ada's note"
  )
})

test("a moderator reaches others' records but can't edit them", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const moderator = await server.signUpWith("moderator", ["notes:moderate"])
  const url = `/api/v1/notes/${await server.createNote(ada.session, "hello")}`
  const headers = moderator.session
  assert.equal((await server.call("GET", url, { headers })).status, 200)
  const edit = { headers, body: { body: "changed" } }
  assert.equal((await server.call("PATCH", url, edit)).status, 403)
  assert.equal((await server.call("DELETE", url, { headers })).status, 200)
})

test("callers can't set fields that aren't theirs to set", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  const extra = {
    id: "nte_chosen",
    ownerId: eve.id,
    stars: 999,
    hidden: "planted",
    createdAt: "2000-01-01T00:00:00.000Z",
  }
  const headers = ada.session
  const note = await server.createNote(headers, "mine")
  const url = `/api/v1/notes/${note}`
  for (const [method, path] of [
    ["POST", "/api/v1/notes"],
    ["PATCH", url],
  ]) {
    await server.call(method, path, { headers, body: { body: "x", ...extra } })
  }
  const listed = await server.must("GET", "/api/v1/notes", { headers })
  for (const row of rows.parse(listed.data)) {
    assert.equal(row.ownerId, ada.id)
    assert.equal(row.stars, 0)
    assert.notEqual(row.id, extra.id)
    assert.notEqual(row.createdAt, extra.createdAt)
  }
  assert.ok(!(await server.storedText()).includes(extra.hidden))
})

test("a user manager can't change sign-in details or grant roles through a user", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const manager = await server.signUpWith("manager", [
    "auth:users.get",
    "auth:users.update",
  ])
  const headers = manager.session
  await server.call("PATCH", `/api/v1/users/${ada.id}`, {
    headers,
    body: {
      name: "Ada",
      email: "eve@example.test",
      passwordHash: "planted",
      roles: ["system_admin"],
    },
  })
  const { data } = await server.must("GET", `/api/v1/users/${ada.id}`, {
    headers,
  })
  assert.equal(z.object({ email: z.string() }).parse(data).email, ada.email)
  const signedIn = await server.must("POST", "/api/v1/auth/sign-in", {
    body: { email: ada.email, password },
  })
  assert.deepEqual(
    z.object({ roles: z.array(z.string()) }).parse(signedIn.data).roles,
    ["authenticated"]
  )

  // A reset token hands over the account, so it takes the account's permissions.
  const reset = await server.call("POST", "/api/v1/auth/password-resets", {
    headers,
    body: { userId: server.admin.id },
  })
  assert.equal(reset.code, "RESET_NOT_ALLOWED")
})

test("sign-up can't choose roles or an ID", async (t) => {
  const server = await startServer(t)
  const response = await server.call("POST", "/api/v1/auth/sign-up", {
    body: {
      email: "eve@example.test",
      password,
      id: server.admin.id,
      roles: ["system_admin"],
    },
  })
  if (response.status === 400) return
  const { user, roles } = z
    .object({
      user: z.object({ id: z.string() }),
      roles: z.array(z.string()),
    })
    .parse(response.data)
  assert.deepEqual(roles, ["authenticated"])
  assert.notEqual(user.id, server.admin.id)
})

test("an API key owns what it creates and sees nothing of its creator's", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const key = await server.createKey("importer")
  const other = await server.createKey("other")
  const theirs = await server.createNote(ada.session, "Ada's")
  const creators = await server.createNote(server.admin.session, "admin's")
  const own = await server.createNote(key.bearer, "imported")
  const list = async (headers: Record<string, string>) => {
    const { data } = await server.must("GET", "/api/v1/notes", { headers })
    return rows.parse(data)
  }
  const [note, ...rest] = await list(key.bearer)
  assert.deepEqual([note.id, note.ownerId, rest], [own, key.id, []])
  for (const id of [theirs, creators]) {
    const headers = key.bearer
    const hidden = await server.call("GET", `/api/v1/notes/${id}`, { headers })
    assert.equal(hidden.status, 404)
  }
  assert.deepEqual(await list(other.bearer), [])
})

test("one user's sessions can't be seen or ended by another", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  const own = await server.must("GET", "/api/v1/auth/sessions", {
    headers: ada.session,
  })
  const [session] = rows.parse(own.data)
  assert.ok(session)
  const theirs = await server.must("GET", "/api/v1/auth/sessions", {
    headers: eve.session,
  })
  assert.ok(rows.parse(theirs.data).every(({ id }) => id !== session.id))

  // The answer for a real session must match the one for an unknown ID.
  const unknown = await server.call(
    "DELETE",
    "/api/v1/auth/sessions/ses_unknown",
    { headers: eve.session, body: {} }
  )
  const attack = await server.call(
    "DELETE",
    `/api/v1/auth/sessions/${session.id}`,
    { headers: eve.session, body: {} }
  )
  assert.equal(attack.status, 404)
  assert.equal(attack.code, unknown.code)
  assert.equal(attack.message, unknown.message)
  await server.must("GET", "/api/v1/auth/session", { headers: ada.session })
})
