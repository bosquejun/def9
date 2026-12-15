import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth, { bearer, session } from "@def9/auth"
import { sqlite, sqliteDb } from "@def9/sqlite"

import { admin, startApp } from "./support/app.ts"

type Server = Awaited<ReturnType<typeof startApp>>

const original = "original password"
const replacement = "replacement password"

const cookieOf = (response: { cookie: string | null }) => ({
  cookie: response.cookie?.split(";")[0] ?? "",
})

async function signUp({ call }: Server, email: string) {
  const response = await call("/sign-up", {
    method: "POST",
    body: { email, password: original },
  })
  assert.equal(response.status, 200)
  return {
    id: response.body.data.user.id as string,
    headers: cookieOf(response),
  }
}

const signIn = ({ call }: Server, email: string, password: string) =>
  call("/sign-in", { method: "POST", body: { email, password } })

const issue = (
  { call }: Server,
  userId: string,
  headers: Record<string, string>
) =>
  call("/password-resets", {
    method: "POST",
    body: { userId: userId },
    headers,
  })

const reset = ({ call }: Server, token: string, password = replacement) =>
  call("/reset-password", { method: "POST", body: { token, password } })

test("changing a password needs the current one and ends other sessions", async () => {
  const server = await startApp(auth())
  try {
    const email = "ada@example.test"
    const ada = await signUp(server, email)
    const other = cookieOf(await signIn(server, email, original))
    const change = (body: object, headers = ada.headers) =>
      server.call("/change-password", { method: "POST", body, headers })
    const body = { currentPassword: original, newPassword: replacement }

    assert.equal((await change(body, { cookie: "" })).status, 401)
    const wrong = await change({ ...body, currentPassword: "a wrong guess" })
    assert.equal(wrong.status, 400)
    assert.equal(wrong.body.error.code, "WRONG_PASSWORD")
    const weak = await change({ ...body, newPassword: "short" })
    assert.equal(weak.body.error.code, "WEAK_PASSWORD")
    // Refused changes leave every session in place.
    assert.equal(
      (await server.call("/session", { headers: other })).status,
      200
    )

    // A reset issued before the change stops working with it.
    const owner = cookieOf(await signIn(server, admin.email, admin.password))
    const pending = await issue(server, ada.id, owner)
    const changed = await change(body)
    assert.deepEqual(changed.body.data, { success: true })
    const stale = await reset(server, pending.body.data.token)
    assert.equal(stale.body.error.code, "INVALID_TOKEN")

    const current = await server.call("/session", { headers: ada.headers })
    assert.equal(current.status, 200)
    assert.equal(
      (await server.call("/session", { headers: other })).status,
      401
    )
    assert.equal(
      (await server.call("/session", { headers: owner })).status,
      200
    )
    assert.equal((await signIn(server, email, original)).status, 401)
    assert.equal((await signIn(server, email, replacement)).status, 200)
  } finally {
    await server.close()
  }
})

test("an admin's reset token sets a new password once and ends every session", async () => {
  const server = await startApp(auth({ strategies: [session(), bearer()] }))
  try {
    const email = "ada@example.test"
    const ada = await signUp(server, email)
    const apiToken = await server.call("/tokens", {
      method: "POST",
      body: { name: "ci" },
      headers: ada.headers,
    })
    const owner = cookieOf(await signIn(server, admin.email, admin.password))

    const replaced = await issue(server, ada.id, owner)
    const issued = await issue(server, ada.id, owner)
    assert.equal(issued.status, 200)
    const { token, expiresAt } = issued.body.data
    const minutes = (Date.parse(expiresAt) - Date.now()) / 60_000
    assert.ok(minutes > 59 && minutes <= 60)
    for (const bad of ["guess", replaced.body.data.token]) {
      const response = await reset(server, bad)
      assert.equal(response.status, 400)
      assert.equal(response.body.error.code, "INVALID_TOKEN")
    }
    // A rejected password leaves the token usable, and issuing changes nothing.
    const weak = await reset(server, token, "short")
    assert.equal(weak.body.error.code, "WEAK_PASSWORD")
    const before = await server.call("/session", { headers: ada.headers })
    assert.equal(before.status, 200)

    const attempts = await Promise.all([
      reset(server, token),
      reset(server, token),
    ])
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 400])
    const done = attempts.find(({ status }) => status === 200)
    assert.ok(done)
    assert.equal(done.body.data.user.id, ada.id)
    assert.equal("passwordHash" in done.body.data.user, false)

    const sessionStatus = async (headers: Record<string, string>) =>
      (await server.call("/session", { headers })).status
    assert.equal(await sessionStatus(ada.headers), 401)
    assert.equal(await sessionStatus(cookieOf(done)), 200)
    assert.equal(
      await sessionStatus({
        authorization: `Bearer ${apiToken.body.data.token}`,
      }),
      200
    )
    assert.equal((await signIn(server, email, original)).status, 401)
    assert.equal((await signIn(server, email, replacement)).status, 200)
  } finally {
    await server.close()
  }
})

test("only a caller who holds a user's permissions can reset their password", async () => {
  const server = await startApp(auth())
  try {
    const manage = server.app.api(auth).asSystem("test")
    const support = await signUp(server, "support@example.test")
    const member = await signUp(server, "member@example.test")
    const owner = await signIn(server, admin.email, admin.password)
    const ownerId = owner.body.data.user.id as string
    assert.equal((await issue(server, member.id, {})).status, 401)
    assert.equal((await issue(server, member.id, support.headers)).status, 403)

    const role = async (name: string, permissions: string[]) => {
      const { data } = await manage.createRole({ name })
      await manage.setRolePermissions({ id: data.id, permissions })
      return data.id
    }
    const supportRole = await role("support", ["auth:users.update"])
    const viewerRole = await role("viewer", ["auth:users.list"])
    await manage.assignRole({ userId: support.id, roleId: supportRole })

    const missing = await issue(server, "missing", support.headers)
    assert.equal(missing.status, 404)
    assert.equal(missing.body.error.code, "USER_NOT_FOUND")
    const takeover = await issue(server, ownerId, support.headers)
    assert.equal(takeover.status, 403)
    assert.equal(takeover.body.error.code, "RESET_NOT_ALLOWED")

    // A token stops working when its user gains more than the issuer holds.
    const issued = await issue(server, member.id, support.headers)
    assert.equal(issued.status, 200)
    await manage.assignRole({ userId: member.id, roleId: viewerRole })
    const outgrown = await reset(server, issued.body.data.token)
    assert.equal(outgrown.body.error.code, "INVALID_TOKEN")

    // Server code can recover the only system admin.
    const { data } = await manage.createResetToken({ userId: ownerId })
    const recovered = await reset(server, data.token)
    assert.deepEqual(recovered.body.data.roles, ["system_admin"])
  } finally {
    await server.close()
  }
})

test("a reset token expires and is stored only as a digest", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-resets-"))
  const server = await startApp(auth(), directory)
  try {
    const ada = await signUp(server, "ada@example.test")
    const { data } = await server.app
      .api(auth)
      .asSystem("test")
      .createResetToken({ userId: ada.id })
    const connection = await sqlite({
      filename: join(directory, "app.sqlite"),
    }).open()
    try {
      const db = sqliteDb<{
        auth__password_resets: { tokenHash: string; expiresAt: string }
      }>(connection)
      const row = await db
        .selectFrom("auth__password_resets")
        .selectAll()
        .executeTakeFirstOrThrow()
      assert.match(row.tokenHash, /^[0-9a-f]{64}$/)
      assert.equal(JSON.stringify(row).includes(data.token), false)
      await db
        .updateTable("auth__password_resets")
        .set({ expiresAt: "2000-01-01T00:00:00.000Z" })
        .execute()
    } finally {
      await connection.close()
    }
    const expired = await reset(server, data.token)
    assert.equal(expired.body.error.code, "INVALID_TOKEN")
  } finally {
    await server.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
