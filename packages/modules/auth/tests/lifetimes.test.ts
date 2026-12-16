import assert from "node:assert/strict"
import { test } from "node:test"

import auth, { basic, bearer, session } from "@def9/auth"

import { startApp } from "./support/app.ts"

const user = { email: "ada@example.test", password: "correct horse" }
const dayMs = 24 * 60 * 60 * 1000

test("session({ ttlDays }) sets when a cookie session expires", async () => {
  const app = await startApp(auth({ strategies: [session({ ttlDays: 7 })] }))
  try {
    const before = Date.now()
    const { cookie } = await app.call("/sign-up", {
      method: "POST",
      body: user,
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

test("without session(), sign-up creates the account but nobody signs in by cookie", async () => {
  const app = await startApp(auth({ strategies: [basic(), bearer()] }))
  try {
    const signUp = await app.call("/sign-up", {
      method: "POST",
      body: user,
    })
    assert.equal(signUp.status, 200)
    assert.equal(signUp.cookie, null)

    for (const password of [user.password, "wrong password"]) {
      const signIn = await app.call("/sign-in", {
        method: "POST",
        body: { ...user, password },
      })
      assert.equal(signIn.status, 403)
      assert.equal(signIn.body.error.code, "SESSIONS_DISABLED")
      assert.equal(signIn.cookie, null)
    }
  } finally {
    await app.close()
  }
})
