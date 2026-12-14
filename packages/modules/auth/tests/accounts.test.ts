import assert from "node:assert/strict"
import { test } from "node:test"

import auth, { basic, bearer, session } from "@def9/auth"
import { createId } from "def9"

import { startApp } from "./support/app.ts"

const account = {
  email: "Ada@Example.test",
  password: "correct horse",
  name: "Ada",
}

test("auth() signs users up, in, and out with cookie sessions in its own tables", async () => {
  const app = await startApp(auth())
  try {
    const signedUp = await app.call("/sign-up", {
      method: "POST",
      body: account,
    })
    assert.equal(signedUp.status, 200)
    assert.equal(signedUp.body.data.user.email, "ada@example.test")
    assert.equal(signedUp.body.data.user.name, "Ada")
    assert.equal("passwordHash" in signedUp.body.data.user, false)
    assert.ok(signedUp.cookie)
    assert.match(
      signedUp.cookie,
      /^__Host-def9_session=[\w-]{43}; Expires=.+; Path=\/; HttpOnly; SameSite=Lax; Secure$/
    )
    const cookie = signedUp.cookie.split(";")[0]

    const current = await app.call("/session", { headers: { cookie } })
    assert.deepEqual(current.body.data, signedUp.body.data)
    assert.equal((await app.call("/session")).status, 401)

    const taken = await app.call("/sign-up", { method: "POST", body: account })
    assert.equal(taken.status, 409)
    assert.equal(taken.body.error.code, "EMAIL_TAKEN")
    const weak = await app.call("/sign-up", {
      method: "POST",
      body: { email: "short@example.test", password: "short" },
    })
    assert.equal(weak.status, 400)
    assert.deepEqual(weak.body.error.details, { minLength: 10 })

    const wrong = await app.call("/sign-in", {
      method: "POST",
      body: { email: account.email, password: "wrong password" },
    })
    assert.equal(wrong.status, 401)
    assert.equal(wrong.body.error.code, "INVALID_CREDENTIALS")
    const unknown = await app.call("/sign-in", {
      method: "POST",
      body: { email: "nobody@example.test", password: "wrong password" },
    })
    assert.equal(unknown.body.error.code, "INVALID_CREDENTIALS")

    const signedIn = await app.call("/sign-in", {
      method: "POST",
      body: { email: "ADA@example.test", password: account.password },
    })
    assert.equal(signedIn.status, 200)
    assert.ok(signedIn.cookie)
    const second = signedIn.cookie.split(";")[0]
    assert.notEqual(second, cookie)

    const signedOut = await app.call("/sign-out", {
      method: "POST",
      body: {},
      headers: { cookie: second },
    })
    assert.equal(signedOut.status, 200)
    assert.deepEqual(signedOut.body.data, { success: true })
    assert.ok(signedOut.cookie)
    assert.match(signedOut.cookie, /^__Host-def9_session=; Max-Age=0;/)
    assert.equal(
      (await app.call("/session", { headers: { cookie: second } })).status,
      401
    )
    // Signing out ends only that session.
    assert.equal(
      (await app.call("/session", { headers: { cookie } })).status,
      200
    )
    assert.equal(
      (await app.call("/sign-out", { method: "POST", body: {} })).status,
      401
    )

    // Only cookie sessions are on by default.
    const basicHeader = `Basic ${Buffer.from(`${account.email}:${account.password}`).toString("base64")}`
    assert.equal(
      (await app.call("/session", { headers: { authorization: basicHeader } }))
        .status,
      401
    )
  } finally {
    await app.close()
  }
})

test("bearer() and basic() add API tokens and email-password credentials", async () => {
  const app = await startApp(
    auth({ strategies: [session(), bearer(), basic()], signUp: true })
  )
  try {
    const { cookie } = await app.call("/sign-up", {
      method: "POST",
      body: account,
    })
    assert.ok(cookie)
    const headers = { cookie: cookie.split(";")[0] }

    const created = await app.call("/tokens", {
      method: "POST",
      body: { name: "CI" },
      headers,
    })
    assert.equal(created.status, 200)
    assert.match(created.body.data.token, /^def9_[\w-]{43}$/)
    assert.match(created.body.data.id, /^tok_/)
    const authorization = `Bearer ${created.body.data.token}`
    const viaToken = await app.call("/session", { headers: { authorization } })
    assert.equal(viaToken.body.data.user.email, "ada@example.test")
    assert.equal(
      (
        await app.call("/session", {
          headers: { authorization: "Bearer def9_unknown" },
        })
      ).status,
      401
    )

    const basicHeader = (password: string) =>
      `Basic ${Buffer.from(`${account.email}:${password}`).toString("base64")}`
    assert.equal(
      (
        await app.call("/session", {
          headers: { authorization: basicHeader(account.password) },
        })
      ).body.data.user.email,
      "ada@example.test"
    )
    assert.equal(
      (
        await app.call("/session", {
          headers: { authorization: basicHeader("nope nope nope") },
        })
      ).status,
      401
    )

    const revoked = await app.call("/tokens/revoke", {
      method: "POST",
      body: { id: created.body.data.id },
      headers: { authorization },
    })
    assert.equal(revoked.status, 200)
    assert.deepEqual(revoked.body.data, { success: true })
    assert.equal(
      (await app.call("/session", { headers: { authorization } })).status,
      401
    )
    const again = await app.call("/tokens/revoke", {
      method: "POST",
      body: { id: created.body.data.id },
      headers,
    })
    assert.equal(again.body.error.code, "TOKEN_NOT_FOUND")
  } finally {
    await app.close()
  }
})

test("custom verify functions replace the built-in lookups", async () => {
  const user = {
    id: createId("usr"),
    email: "service@example.test",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  const app = await startApp(
    auth({
      strategies: [
        bearer({ verify: (token) => (token === "service-key" ? user : null) }),
        basic({
          verify: (name, password) =>
            name === "robot" && password === "secret" ? user : null,
        }),
      ],
      signUp: false,
    })
  )
  try {
    const bearerSession = await app.call("/session", {
      headers: { authorization: "Bearer service-key" },
    })
    assert.equal(bearerSession.body.data.user.id, user.id)
    const basicSession = await app.call("/session", {
      headers: {
        authorization: `Basic ${Buffer.from("robot:secret").toString("base64")}`,
      },
    })
    assert.equal(basicSession.body.data.user.id, user.id)
    const disabled = await app.call("/sign-up", {
      method: "POST",
      body: account,
    })
    assert.equal(disabled.status, 403)
    assert.equal(disabled.body.error.code, "SIGN_UP_DISABLED")
  } finally {
    await app.close()
  }
})
