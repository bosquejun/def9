import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { DatabaseSync } from "node:sqlite"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import auth, { bearer, session } from "@def9/auth"

import { admin, startApp } from "./support/app.ts"

/** Starts an app whose database can be made to refuse one kind of write. */
async function start(t: TestContext, options?: { setup: boolean }) {
  const directory = mkdtempSync(join(tmpdir(), "def9-atomic-"))
  const server = await startApp(
    auth({ strategies: [session(), bearer()] }),
    directory,
    options
  )
  const database = new DatabaseSync(join(directory, "app.sqlite"))
  t.after(async () => {
    database.close()
    await server.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const count = (table: string) =>
    database.prepare(`select count(*) as n from ${table}`).get()?.n
  /** Runs the request while the write fails, and expects a 500. */
  async function failing(
    write: string,
    request: () => ReturnType<typeof server.call>
  ) {
    database.exec(
      `create trigger refuse before ${write} begin select raise(abort, 'refused'); end`
    )
    assert.equal((await request()).status, 500)
    database.exec("drop trigger refuse")
  }
  const post = (path: string, body: object, cookie?: string) =>
    server.call(path, {
      method: "POST",
      body,
      headers: cookie ? { cookie } : {},
    })
  async function signIn(password = admin.password) {
    const { status, cookie } = await post("/sign-in", { ...admin, password })
    return { status, cookie: cookie?.split(";")[0] ?? "" }
  }
  return { server, count, failing, post, signIn }
}

test("a failed setup keeps its token and leaves no account", async (t) => {
  const { server, count, failing, post } = await start(t, { setup: false })
  const setUp = () => post("/setup", { ...admin, token: server.setupToken })
  await failing("insert on auth__user_roles", setUp)
  assert.equal(count("auth__users"), 0)
  assert.equal((await setUp()).status, 200)
})

test("a failed sign-up leaves the email free", async (t) => {
  const { failing, post } = await start(t)
  const signUp = () =>
    post("/sign-up", { email: "ada@example.test", password: "correct horse" })
  await failing("insert on auth__sessions", signUp)
  assert.equal((await signUp()).status, 200)
})

test("a password changes only if the old sessions end", async (t) => {
  const { server, failing, post, signIn } = await start(t)
  const { cookie } = await signIn()
  await signIn()
  const change = () =>
    post(
      "/change-password",
      { currentPassword: admin.password, newPassword: "another password" },
      cookie
    )
  await failing("delete on auth__sessions", change)
  assert.equal((await signIn("another password")).status, 401)
  assert.equal((await signIn()).status, 200)

  const { data } = await server.app.api(auth).asSystem("test").users.list()
  const issued = await post("/password-resets", { userId: data[0].id }, cookie)
  const reset = () =>
    post("/reset-password", {
      token: issued.body.data.token,
      password: "reset password",
    })
  await failing("delete on auth__sessions", reset)
  assert.equal((await signIn()).status, 200)
  assert.equal((await reset()).status, 200)
  assert.equal((await signIn("reset password")).status, 200)
})

test("a failed API key isn't stored", async (t) => {
  const { count, failing, post, signIn } = await start(t)
  const { cookie } = await signIn()
  const role = await post("/roles", { name: "reader" }, cookie)
  const create = () =>
    post("/api-keys", { name: "ci", roleIds: [role.body.data.id] }, cookie)
  await failing("insert on auth__api_key_roles", create)
  assert.equal(count("auth__api_keys"), 0)
  assert.equal((await create()).status, 200)
})

test("a role never keeps only part of a change to its permissions", async (t) => {
  const { server, failing, post, signIn } = await start(t)
  const { cookie } = await signIn()
  const role = await post("/roles", { name: "editor" }, cookie)
  const path = `/roles/permissions/${role.body.data.id}`
  const set = (permissions: string[]) =>
    server.call(path, {
      method: "PUT",
      body: { permissions },
      headers: { cookie },
    })
  const read = async () =>
    (await server.call(path, { headers: { cookie } })).body.data.permissions
  const before = ["auth:users.list"]
  const after = ["auth:apiKeys.manage"]
  assert.equal((await set(before)).status, 200)
  // The new permission is written before the old one is taken away.
  await failing("delete on auth__role_permissions", () => set(after))
  assert.deepEqual(await read(), before)
  assert.equal((await set(after)).status, 200)
  assert.deepEqual(await read(), after)
})
