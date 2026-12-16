import assert from "node:assert/strict"
import { test } from "node:test"

import auth from "@def9/auth"

import { admin, startApp } from "./support/app.ts"

const statuses = (responses: { status: number }[]) =>
  responses.map(({ status }) => status).sort()

test("simultaneous sign-ups for one email create one account", async (t) => {
  const app = await startApp(auth())
  t.after(() => app.close())
  const responses = await Promise.all(
    Array.from({ length: 4 }, () =>
      app.call("/sign-up", {
        method: "POST",
        body: { email: "ada@example.test", password: "correct horse" },
      })
    )
  )
  assert.deepEqual(statuses(responses), [200, 409, 409, 409])
  for (const { status, body } of responses) {
    if (status === 409) assert.equal(body.error.code, "EMAIL_TAKEN")
  }
  assert.deepEqual(app.errors, [])
})

test("simultaneous roles with one name create or rename only one", async (t) => {
  const app = await startApp(auth())
  t.after(() => app.close())
  const signIn = await app.call("/sign-in", { method: "POST", body: admin })
  const headers = { cookie: signIn.cookie?.split(";")[0] ?? "" }
  const create = (name: string) =>
    app.call("/roles", { method: "POST", body: { name }, headers })

  const created = await Promise.all(
    Array.from({ length: 4 }, () => create("editor"))
  )
  assert.deepEqual(statuses(created), [201, 409, 409, 409])

  const others = [await create("writer"), await create("reviewer")]
  const renamed = await Promise.all(
    others.map(({ body }) =>
      app.call(`/roles/${body.data.id}`, {
        method: "PATCH",
        body: { name: "author" },
        headers,
      })
    )
  )
  assert.deepEqual(statuses(renamed), [200, 409])
  for (const { status, body } of [...created, ...renamed]) {
    if (status === 409) assert.equal(body.error.code, "ROLE_NAME_TAKEN")
  }
  assert.deepEqual(app.errors, [])
})

test("callers without access learn nothing about an operation's input", async (t) => {
  const app = await startApp(auth())
  t.after(() => app.close())
  const { cookie } = await app.call("/sign-up", {
    method: "POST",
    body: { email: "bob@example.test", password: "correct horse" },
  })
  const headers = { cookie: cookie?.split(";")[0] ?? "" }
  const invalid = { method: "POST", body: { name: 1 } }
  assert.equal((await app.call("/roles", invalid)).status, 401)
  assert.equal((await app.call("/roles", { ...invalid, headers })).status, 403)
  assert.equal((await app.call("/users/get-many")).status, 401)
})

test("simultaneous password resets for one user both succeed", async (t) => {
  const app = await startApp(auth())
  t.after(() => app.close())
  const { body } = await app.call("/sign-up", {
    method: "POST",
    body: { email: "eve@example.test", password: "correct horse" },
  })
  const signIn = await app.call("/sign-in", { method: "POST", body: admin })
  const headers = { cookie: signIn.cookie?.split(";")[0] ?? "" }
  const issued = await Promise.all(
    [1, 2].map(() =>
      app.call("/password-resets", {
        method: "POST",
        body: { userId: body.data.user.id },
        headers,
      })
    )
  )
  assert.deepEqual(app.errors, [])
  assert.deepEqual(statuses(issued), [200, 200])
  // Only the reset stored last works.
  const used = await Promise.all(
    issued.map(({ body }) =>
      app.call("/reset-password", {
        method: "POST",
        body: { token: body.data.token, password: "another horse" },
      })
    )
  )
  assert.equal(used.filter(({ status }) => status === 200).length, 1)
})
