import assert from "node:assert/strict"
import { test } from "node:test"

import auth, { basic, bearer, session } from "@def9/auth"

import { startApp } from "./support/app.ts"

const account = { email: "ada@example.test", password: "correct horse" }
const dayMs = 24 * 60 * 60 * 1000

function basicHeader({ email, password }: { email: string; password: string }) {
  return `Basic ${Buffer.from(`${email}:${password}`).toString("base64")}`
}

test("session({ ttlDays }) sets when a cookie session expires", async () => {
  const app = await startApp(auth({ strategies: [session({ ttlDays: 7 })] }))
  try {
    const before = Date.now()
    const { cookie } = await app.call("/sign-up", {
      method: "POST",
      body: account,
    })
    assert.ok(cookie)
    const expiry = /Expires=([^;]+)/.exec(cookie)
    assert.ok(expiry)
    const expires = Date.parse(expiry[1])
    // Cookie dates have whole-second precision.
    assert.ok(Math.abs(expires - (before + 7 * dayMs)) < 5_000)
  } finally {
    await app.close()
  }
})

test("API tokens expire, default to bearer({ ttlDays }), and can't outlive it", async (t) => {
  const app = await startApp(
    auth({ strategies: [session(), bearer({ ttlDays: 30 })] })
  )
  try {
    const { cookie } = await app.call("/sign-up", {
      method: "POST",
      body: account,
    })
    assert.ok(cookie)
    const headers = { cookie: cookie.split(";")[0] }
    const create = (body: { name: string; expiresInDays?: number }) =>
      app.call("/tokens", { method: "POST", body, headers })

    const defaulted = await create({ name: "CI" })
    const lifetime =
      Date.parse(defaulted.body.data.expiresAt) -
      Date.parse(defaulted.body.data.createdAt)
    assert.equal(Math.round(lifetime / dayMs), 30)

    const tooLong = await create({ name: "Forever", expiresInDays: 31 })
    assert.equal(tooLong.status, 400)
    assert.equal(tooLong.body.error.code, "TOKEN_TTL_TOO_LONG")
    assert.deepEqual(tooLong.body.error.details, { maxDays: 30 })

    const short = await create({ name: "Deploy", expiresInDays: 1 })
    const authorization = `Bearer ${short.body.data.token}`
    const check = () => app.call("/session", { headers: { authorization } })
    assert.equal((await check()).status, 200)

    t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 2 * dayMs })
    assert.equal((await check()).status, 401)
    // The longer-lived token still works.
    const ci = `Bearer ${defaulted.body.data.token}`
    assert.equal(
      (await app.call("/session", { headers: { authorization: ci } })).status,
      200
    )
  } finally {
    t.mock.timers.reset()
    await app.close()
  }
})

test("without session(), sign-up creates the account but nobody signs in by cookie", async () => {
  const app = await startApp(auth({ strategies: [basic(), bearer()] }))
  try {
    const signUp = await app.call("/sign-up", {
      method: "POST",
      body: account,
    })
    assert.equal(signUp.status, 200)
    assert.equal(signUp.cookie, null)

    for (const password of [account.password, "wrong password"]) {
      const signIn = await app.call("/sign-in", {
        method: "POST",
        body: { ...account, password },
      })
      assert.equal(signIn.status, 403)
      assert.equal(signIn.body.error.code, "SESSIONS_DISABLED")
      assert.equal(signIn.cookie, null)
    }

    // Basic credentials can still create an API token.
    const created = await app.call("/tokens", {
      method: "POST",
      body: { name: "CLI" },
      headers: { authorization: basicHeader(account) },
    })
    assert.equal(created.status, 200)
  } finally {
    await app.close()
  }
})

test("without bearer(), createToken refuses to issue tokens nothing accepts", async () => {
  const app = await startApp(auth())
  try {
    const { cookie } = await app.call("/sign-up", {
      method: "POST",
      body: account,
    })
    assert.ok(cookie)
    const created = await app.call("/tokens", {
      method: "POST",
      body: { name: "CI" },
      headers: { cookie: cookie.split(";")[0] },
    })
    assert.equal(created.status, 403)
    assert.equal(created.body.error.code, "TOKENS_DISABLED")
  } finally {
    await app.close()
  }
})
