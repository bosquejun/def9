// OWASP API2:2023, broken authentication.
import assert from "node:assert/strict"
import { test } from "node:test"

import { password, startServer } from "./support/app.ts"

const sessionPath = "/api/v1/auth/session"

test("the session cookie is secure and new for every sign-in", async (t) => {
  const server = await startServer(t)
  const { email } = server.admin
  const planted = `__Host-def9_session=${"a".repeat(43)}`
  const signIn = () =>
    server.must("POST", "/api/v1/auth/sign-in", {
      headers: { cookie: planted },
      body: { email, password },
    })
  const first = await signIn()
  const second = await signIn()
  for (const { setCookie } of [first, second]) {
    const [pair, ...attributes] = (setCookie ?? "").split("; ")
    assert.match(pair, /^__Host-def9_session=[A-Za-z0-9_-]{43}$/)
    assert.deepEqual(
      attributes.filter((name) => !name.startsWith("Expires=")).sort(),
      ["HttpOnly", "Path=/", "SameSite=Lax", "Secure"]
    )
  }
  assert.notEqual(first.session.cookie, second.session.cookie)
  // An attacker who planted a cookie before sign-in gains nothing from it.
  assert.notEqual(first.session.cookie, planted)
  const headers = { cookie: planted }
  assert.equal((await server.call("GET", sessionPath, { headers })).status, 401)
})

test("signing out ends the session on the server", async (t) => {
  const server = await startServer(t)
  const headers = server.admin.session
  await server.must("GET", sessionPath, { headers })
  const out = await server.must("POST", "/api/v1/auth/sign-out", { headers })
  assert.match(out.setCookie ?? "", /^__Host-def9_session=; Max-Age=0/)
  assert.equal((await server.call("GET", sessionPath, { headers })).status, 401)
})

test("a removed user's session and password stop working", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const credentials = [ada.session, ada.basic]
  for (const headers of credentials) {
    await server.must("GET", sessionPath, { headers })
  }
  await server.must("DELETE", `/api/v1/users/${ada.id}`, {
    headers: server.admin.session,
  })
  for (const headers of credentials) {
    const { status } = await server.call("GET", sessionPath, { headers })
    assert.equal(status, 401)
  }
})

test("a revoked API key stops working at once", async (t) => {
  const server = await startServer(t)
  const key = await server.createKey("ci")
  const read = () =>
    server.call("GET", "/api/v1/notes", { headers: key.bearer })
  assert.equal((await read()).status, 200)
  await server.must("POST", "/api/v1/auth/api-keys/revoke", {
    headers: server.admin.session,
    body: { id: key.id },
  })
  assert.equal((await read()).status, 401)
})

test("credentials only work where they belong", async (t) => {
  const server = await startServer(t)
  const { session, basic } = server.admin
  const { key } = await server.createKey("ci")
  const token = session.cookie.split("=")[1]
  const attempts: Record<string, Record<string, string>> = {
    "a session token as a key": { authorization: `Bearer ${token}` },
    "a key as a session": { cookie: `__Host-def9_session=${key}` },
    "the insecure cookie name": { cookie: `def9_session=${token}` },
    "two session cookies": { cookie: `${session.cookie}; ${session.cookie}` },
    "a key without a scheme": { authorization: key },
    "a key as Basic": { authorization: `Basic ${key}` },
    "a key in other case": { authorization: `Bearer ${key.toUpperCase()}` },
    "a shortened key": { authorization: `Bearer ${key.slice(0, -1)}` },
    "Basic without a colon": { authorization: `Basic ${btoa("admin")}` },
    "Basic that isn't base64": { authorization: "Basic %%%" },
    "a truncated Basic password": {
      authorization: basic.authorization.slice(0, -6),
    },
    "an empty scheme": { authorization: " " },
    "a huge header": { authorization: `Bearer def9_${"a".repeat(8000)}` },
    "SQL in a key": { authorization: "Bearer def9_' OR '1'='1" },
  }
  for (const [name, headers] of Object.entries(attempts)) {
    const { status } = await server.call("GET", sessionPath, { headers })
    assert.equal(status, 401, name)
  }
  for (const query of [`access_token=${key}`, `token=${token}`]) {
    const { status } = await server.call("GET", `/api/v1/notes?${query}`)
    assert.equal(status, 401, "credentials in the URL")
  }
})

test("sign-in doesn't reveal which emails have accounts", async (t) => {
  const server = await startServer(t)
  const attempt = async (email: string) => {
    const { status, code, message } = await server.call(
      "POST",
      "/api/v1/auth/sign-in",
      { body: { email, password: "not the password" } }
    )
    return { status, code, message }
  }
  const known = await attempt(server.admin.email)
  assert.equal(known.status, 401)
  assert.deepEqual(await attempt("nobody@example.test"), known)
})

test("guessing a password over HTTP is cut off", async (t) => {
  const server = await startServer(t)
  const statuses: number[] = []
  for (let guess = 0; guess < 11; guess++) {
    const { status } = await server.call("POST", "/api/v1/auth/sign-in", {
      // Direct callers can't reset their count by claiming another address.
      headers: { "x-forwarded-for": `203.0.113.${guess}` },
      body: { email: server.admin.email, password: `guess ${guess}` },
    })
    statuses.push(status)
  }
  assert.deepEqual(statuses, [...Array<number>(10).fill(401), 429])
})
