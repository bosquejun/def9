import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth from "@def9/auth"
import { testDatabase, testDb } from "@def9/test-support"

import { admin, startApp } from "./support/app.ts"

const post = (body: object) => ({ method: "POST", body })
const configured = "a-setup-token-of-at-least-32-characters"

test("accounts wait for setup, which creates one system admin and signs them in", async () => {
  const server = await startApp(auth(), undefined, { setup: false })
  try {
    const { call, setupToken } = server
    assert.ok(setupToken)
    const status = async () => (await call("/setup")).body.data
    const signUpOpen = async () => (await call("/sign-up")).body.data.open
    assert.deepEqual(await status(), { needed: true })
    assert.equal(await signUpOpen(), false)
    for (const path of ["/sign-up", "/sign-in"]) {
      const blocked = await call(path, post(admin))
      assert.equal(blocked.status, 403)
      assert.equal(blocked.body.error.code, "SETUP_REQUIRED")
    }
    const guess = await call("/setup", post({ ...admin, token: "guess" }))
    assert.equal(guess.status, 400)
    assert.equal(guess.body.error.code, "INVALID_TOKEN")
    // A rejected password leaves the token usable.
    const weak = { ...admin, password: "short", token: setupToken }
    const refused = await call("/setup", post(weak))
    assert.equal(refused.body.error.code, "WEAK_PASSWORD")

    // Only one of two simultaneous requests can use the token.
    const attempts = await Promise.all(
      ["admin@example.test", "rival@example.test"].map((email) =>
        call("/setup", post({ ...admin, email, token: setupToken }))
      )
    )
    const [created] = attempts.filter(({ status }) => status === 200)
    assert.equal(attempts.filter(({ status }) => status === 200).length, 1)
    assert.deepEqual(created.body.data.roles, ["authenticated", "system_admin"])
    const cookie = created.cookie?.split(";")[0] ?? ""
    const roles = await call("/roles", { headers: { cookie } })
    assert.equal(roles.status, 200)
    const names = roles.body.data.map(({ name }: { name: string }) => name)
    assert.deepEqual(names.sort(), ["authenticated", "public", "system_admin"])

    assert.deepEqual(await status(), { needed: false })
    const again = await call("/setup", post({ ...admin, token: setupToken }))
    assert.equal(again.status, 404)
    assert.equal(again.body.error.code, "SETUP_DONE")
    assert.equal(await signUpOpen(), true)
    const member = { email: "member@example.test", password: "long password" }
    assert.equal((await call("/sign-up", post(member))).status, 200)
  } finally {
    await server.close()
  }
})

test("a setup token expires, is stored as a digest, and is replaced on the next start", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-setup-"))
  const start = () => startApp(auth(), directory, { setup: false })
  try {
    const first = await start()
    const connection = await testDatabase({ directory }).open()
    const db = testDb<{
      auth__setup: { tokenHash: string; expiresAt: string }
    }>(connection)
    const row = await db
      .selectFrom("auth__setup")
      .selectAll()
      .executeTakeFirstOrThrow()
    assert.match(row.tokenHash, /^[0-9a-f]{64}$/)
    await db
      .updateTable("auth__setup")
      .set({ expiresAt: "2000-01-01T00:00:00.000Z" })
      .execute()
    await connection.close()
    const body = { ...admin, token: first.setupToken }
    const expired = await first.call("/setup", post(body))
    assert.equal(expired.body.error.code, "INVALID_TOKEN")
    await first.close()

    const second = await start()
    assert.notEqual(second.setupToken, first.setupToken)
    assert.equal((await second.call("/setup", post(body))).status, 400)
    const fresh = { ...admin, token: second.setupToken }
    assert.equal((await second.call("/setup", post(fresh))).status, 200)
    await second.close()

    const third = await start()
    assert.equal(third.setupToken, undefined)
    assert.equal((await third.call("/sign-in", post(admin))).status, 200)
    await third.close()
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test("a configured setup token is never logged and can promote an existing account", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-setup-"))
  const start = (options: Parameters<typeof auth>[0]) =>
    startApp(auth(options), directory, { setup: false })
  try {
    // An app that checks permissions itself has no system admin to set up.
    const custom = await start({ hasPermission: () => false })
    assert.equal(custom.setupToken, undefined)
    assert.equal((await custom.call("/setup")).body.data.needed, false)
    assert.equal((await custom.call("/sign-up", post(admin))).status, 200)
    const unused = await custom.call(
      "/setup",
      post({ ...admin, token: configured })
    )
    assert.equal(unused.body.error.code, "SETUP_DONE")
    await custom.close()

    const server = await start({ setupToken: configured })
    assert.equal(server.setupToken, undefined)
    const stolen = { ...admin, password: "not the password" }
    const taken = await server.call(
      "/setup",
      post({ ...stolen, token: configured })
    )
    assert.equal(taken.body.error.code, "EMAIL_TAKEN")
    const promoted = await server.call(
      "/setup",
      post({ ...admin, token: configured })
    )
    assert.equal(promoted.status, 200)
    assert.deepEqual(promoted.body.data.roles, [
      "authenticated",
      "system_admin",
    ])
    await server.close()
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
