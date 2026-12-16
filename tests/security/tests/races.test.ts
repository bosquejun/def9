// Requests that arrive together, where checking and then acting isn't enough.
// Removing the last admins at once is tested in packages/modules/auth, because
// requests to a SQLite app never interleave between the check and the removal.
import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"

import { password, startServer } from "./support/app.ts"

const rows = z.array(z.object({ id: z.string() }))
const tokenSchema = z.object({ token: z.string() })

/** How many times each race runs, since one attempt may miss it. */
const rounds = 8

const together = <Result>(
  count: number,
  send: (index: number) => Promise<Result>
) => Promise.all(Array.from({ length: count }, (_, index) => send(index)))

/** Counts responses by status and code, such as `{ "200": 1, "409 EMAIL_TAKEN": 7 }`. */
function tally(responses: { status: number; code?: string }[]) {
  const counts: Record<string, number> = {}
  for (const { status, code } of responses) {
    const name = code ? `${status} ${code}` : String(status)
    counts[name] = (counts[name] ?? 0) + 1
  }
  return counts
}

test("the setup token creates one system admin", async (t) => {
  const server = await startServer(t, { limits: false, setup: false })
  const responses = await together(8, (index) =>
    server.call("POST", "/api/v1/auth/setup", {
      body: {
        token: server.setupToken,
        email: `admin${index}@example.test`,
        password,
      },
    })
  )
  const counts = tally(responses)
  assert.equal(counts["200"], 1)
  const winner = responses.find(({ status }) => status === 200)
  const { data } = await server.must("GET", "/api/v1/users", {
    headers: winner?.session,
  })
  assert.equal(rows.parse(data).length, 1)
})

test("one sign-up wins an email address", async (t) => {
  const server = await startServer(t, { limits: false })
  const responses = await together(8, () =>
    server.call("POST", "/api/v1/auth/sign-up", {
      body: { email: "Same@example.test", password },
    })
  )
  assert.deepEqual(tally(responses), { "200": 1, "409 EMAIL_TAKEN": 7 })
})

test("a password reset token works once", async (t) => {
  const server = await startServer(t, { limits: false })
  const ada = await server.signUp("ada")
  const { data } = await server.must("POST", "/api/v1/auth/password-resets", {
    headers: server.admin.session,
    body: { userId: ada.id },
  })
  const { token } = tokenSchema.parse(data)
  const passwordFor = (index: number) => `a brand new password ${index}`
  const responses = await together(8, (index) =>
    server.call("POST", "/api/v1/auth/reset-password", {
      body: { token, password: passwordFor(index) },
    })
  )
  assert.deepEqual(tally(responses), { "200": 1, "400 INVALID_TOKEN": 7 })
  const winner = responses.findIndex(({ status }) => status === 200)
  await server.must("POST", "/api/v1/auth/sign-in", {
    body: { email: ada.email, password: passwordFor(winner) },
  })
})

test("no session started with the old password survives a password change", async (t) => {
  const server = await startServer(t, { limits: false })
  for (let round = 0; round < rounds; round++) {
    const user = await server.signUp(`user-${round}`)
    const changing = server.must("POST", "/api/v1/auth/change-password", {
      headers: user.session,
      body: { currentPassword: password, newPassword: "a whole new password" },
    })
    const signIns = together(12, async (index) => {
      await new Promise((resolve) => setTimeout(resolve, index * 15))
      return server.call("POST", "/api/v1/auth/sign-in", {
        body: { email: user.email, password },
      })
    })
    await changing
    for (const { status, session } of await signIns) {
      if (status !== 200) continue
      const kept = await server.call("GET", "/api/v1/auth/session", {
        headers: session,
      })
      assert.equal(kept.status, 401, `round ${round}: an old session survived`)
    }
  }
})

test("removing a user while they sign in leaves no session or error", async (t) => {
  const server = await startServer(t, { limits: false })
  for (let round = 0; round < rounds; round++) {
    const user = await server.signUp(`user-${round}`)
    const signIns = together(8, async (index) => {
      await new Promise((resolve) => setTimeout(resolve, index * 10))
      return server.call("POST", "/api/v1/auth/sign-in", {
        body: { email: user.email, password },
      })
    })
    await new Promise((resolve) => setTimeout(resolve, 60))
    await server.must("DELETE", `/api/v1/users/${user.id}`, {
      headers: server.admin.session,
    })
    for (const { status, session, text } of await signIns) {
      assert.ok(status === 200 || status === 401, text)
      if (status !== 200) continue
      const kept = await server.call("GET", "/api/v1/auth/session", {
        headers: session,
      })
      assert.equal(kept.status, 401)
    }
  }
})
