// OWASP API2:2023, broken authentication, when a provider such as Google says
// who someone is. The attacks are those of RFC 9700, section 4.
import assert from "node:assert/strict"
import { test } from "node:test"

import { z } from "zod"

import { password, startServer, type Server } from "./support/app.ts"
import {
  connect,
  finish,
  leaveForGoogle,
  returnTo,
  start,
} from "./support/providers.ts"

const sessionPath = "/api/v1/auth/session"
const signedInSchema = z.object({
  user: z.object({ id: z.string(), email: z.string() }),
  roles: z.array(z.string()),
})

/** Checks that nobody is signed in by a call, and why. */
async function assertRefused(
  server: Server,
  request: { headers?: Record<string, string>; body: unknown },
  expected: [status: number, code: string]
) {
  const { status, code, setCookie } = await server.call("POST", finish, request)
  assert.deepEqual([status, code], expected)
  assert.equal(setCookie, null)
}

test("only the browser that went to a provider can finish there", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  const work = { email: "ada@work.test" }
  const adas = server.providers.addAccount("google", work)
  const eves = server.providers.addAccount("google", { email: "eve@home.test" })
  const expired: [number, string] = [400, "SIGN_IN_EXPIRED"]

  // Eve has Ada open the address that Eve came back to. If that worked, Eve's
  // Google account would open Ada's account from then on.
  const planted = await leaveForGoogle(server, eves, {
    headers: eve.session,
    path: connect,
  })
  await assertRefused(
    server,
    { headers: ada.session, body: planted.back },
    expired
  )
  // Or Ada would be signed in as Eve, and leave her data in Eve's account.
  const lure = await leaveForGoogle(server, eves)
  await assertRefused(server, { body: lure.back }, expired)
  await assertRefused(
    server,
    { headers: ada.session, body: lure.back },
    expired
  )

  // Eve also got hold of the address that Ada came back to.
  const stolen = await leaveForGoogle(server, adas)
  const own = await leaveForGoogle(server, eves)
  for (const headers of [{}, eve.session, own.headers]) {
    await assertRefused(server, { headers, body: stolen.back }, expired)
  }
  // Ada's code with a state of her own gets as far as Google, which refuses it.
  await assertRefused(
    server,
    {
      headers: own.headers,
      body: { state: own.back.state, code: stolen.back.code },
    },
    expired
  )

  for (const { session: headers } of [ada, eve]) {
    const methods = await server.must("GET", "/api/v1/auth/sign-in-methods", {
      headers,
    })
    assert.deepEqual(methods.data, { hasPassword: true, identities: [] })
  }
})

test("a sign-in with a provider starts a session that nobody knew before", async (t) => {
  const server = await startServer(t)
  const account = server.providers.addAccount("google", {
    email: "ada@example.test",
  })
  const planted = { cookie: `__Host-def9_session=${"a".repeat(43)}` }
  const { setCookie, headers, back } = await leaveForGoogle(server, account, {
    headers: planted,
  })
  // While they're away the browser holds a token of its own, as well guarded
  // as a session. It lasts ten minutes and opens nothing.
  const [pair = "", ...attributes] = (setCookie ?? "").split("; ")
  assert.match(pair, /^__Host-def9_session=[A-Za-z0-9_-]{43}$/)
  assert.deepEqual(
    attributes.filter((name) => !name.startsWith("Expires=")).sort(),
    ["HttpOnly", "Path=/", "SameSite=Lax", "Secure"]
  )
  const expires = attributes.find((name) => name.startsWith("Expires="))
  const minutes = (Date.parse(expires?.slice(8) ?? "") - Date.now()) / 60_000
  assert.ok(minutes > 8 && minutes <= 10, `It lasts ${minutes} minutes`)
  assert.equal((await server.call("GET", sessionPath, { headers })).status, 401)

  const signedIn = await server.must("POST", finish, { headers, body: back })
  const cookies = [planted.cookie, headers.cookie, signedIn.session.cookie]
  assert.equal(new Set(cookies).size, 3)
  for (const cookie of [planted.cookie, headers.cookie]) {
    const { status } = await server.call("GET", sessionPath, {
      headers: { cookie: cookie ?? "" },
    })
    assert.equal(status, 401)
  }
  await server.must("GET", sessionPath, { headers: signedIn.session })
  // The code and the state are used up.
  await assertRefused(server, { headers, body: back }, [400, "SIGN_IN_EXPIRED"])
})

test("an email address at a provider opens nobody's account", async (t) => {
  const server = await startServer(t)
  // Eve got herself an account at Google with the admin's address.
  for (const [emailVerified, expected] of [
    [true, [409, "EMAIL_TAKEN"]],
    [false, [403, "EMAIL_NOT_VERIFIED"]],
  ] as const) {
    const account = server.providers.addAccount("google", {
      email: server.admin.email.toUpperCase(),
      emailVerified,
    })
    const { headers, back } = await leaveForGoogle(server, account)
    await assertRefused(server, { headers, body: back }, [...expected])
  }

  // Eve signed up with Ada's address first, and waits for Ada to use Google.
  // Sharing the account would let Eve in with the password she chose.
  await server.signUp("ada")
  const adas = server.providers.addAccount("google", {
    email: "ada@example.test",
  })
  const { headers, back } = await leaveForGoogle(server, adas)
  await assertRefused(server, { headers, body: back }, [409, "EMAIL_TAKEN"])
})

test("a password reset shuts out an account that an intruder connected", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  // Eve got into Ada's account, and connects her own accounts to keep a way in.
  const eves = ["eve@home.test", "eve@work.test"].map((email) =>
    server.providers.addAccount("google", { email })
  )
  const [first, second] = await Promise.all(
    eves.map((account) =>
      leaveForGoogle(server, account, { headers: ada.session, path: connect })
    )
  )
  assert.ok(first && second)
  await server.must("POST", finish, {
    headers: first.headers,
    body: first.back,
  })

  // Ada notices, and support resets her password while Eve connects another.
  let owner: Record<string, string> = {}
  server.providers.faults.meanwhile = async () => {
    const issued = await server.must("POST", "/api/v1/auth/password-resets", {
      headers: server.admin.session,
      body: { userId: ada.id },
    })
    const { token } = z.object({ token: z.string() }).parse(issued.data)
    const reset = await server.must("POST", "/api/v1/auth/reset-password", {
      body: { token, password: "a new and long password" },
    })
    owner = reset.session
  }
  await assertRefused(server, { headers: second.headers, body: second.back }, [
    403,
    "RECENT_SIGN_IN_REQUIRED",
  ])

  const methods = await server.must("GET", "/api/v1/auth/sign-in-methods", {
    headers: owner,
  })
  assert.deepEqual(methods.data, { hasPassword: true, identities: [] })
  // Eve's accounts are strangers' now, so they only open accounts of her own.
  for (const account of eves) {
    const { headers, back } = await leaveForGoogle(server, account)
    const response = await server.must("POST", finish, { headers, body: back })
    const { user } = signedInSchema.parse(response.data)
    assert.notEqual(user.id, ada.id)
    assert.equal(user.email, account.email)
  }
})

test("a provider opens a new account for someone who was removed", async (t) => {
  const server = await startServer(t)
  const account = server.providers.addAccount("google", {
    email: "ada@example.test",
  })
  async function signIn() {
    const { headers, back } = await leaveForGoogle(server, account)
    const response = await server.must("POST", finish, { headers, body: back })
    return { ...signedInSchema.parse(response.data), headers: response.session }
  }
  const before = await signIn()
  const admin = server.admin.session
  await server.must("POST", "/api/v1/auth/roles/assignments", {
    headers: admin,
    body: { userId: before.user.id, roleId: "rol_system_admin-built-in" },
  })
  assert.deepEqual((await signIn()).roles, ["authenticated", "system_admin"])
  await server.must("DELETE", `/api/v1/users/${before.user.id}`, {
    headers: admin,
  })
  const removed = { headers: before.headers }
  assert.equal((await server.call("GET", sessionPath, removed)).status, 401)
  const after = await signIn()
  assert.notEqual(after.user.id, before.user.id)
  assert.deepEqual(after.roles, ["authenticated"])
})

test("one user's connected accounts can't be seen or removed by another", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const eve = await server.signUp("eve")
  const account = server.providers.addAccount("google", { email: null })
  const { headers, back } = await leaveForGoogle(server, account, {
    headers: ada.session,
    path: connect,
  })
  await server.must("POST", finish, { headers, body: back })

  const methods = z.object({
    identities: z.array(z.object({ id: z.string() })),
  })
  const identitiesOf = async (headers: Record<string, string>) => {
    const path = "/api/v1/auth/sign-in-methods"
    const { data } = await server.must("GET", path, { headers })
    return methods.parse(data).identities
  }
  const [identity] = await identitiesOf(ada.session)
  assert.ok(identity)
  for (const { session } of [eve, server.admin]) {
    assert.deepEqual(await identitiesOf(session), [])
    // The answer for a real one must match the one for an unknown ID.
    const [attack, unknown] = await Promise.all(
      [identity.id, "idn_unknown"].map((id) =>
        server.call("DELETE", `/api/v1/auth/identities/${id}`, {
          headers: session,
          body: {},
        })
      )
    )
    assert.equal(attack?.status, 404)
    assert.equal(attack?.code, unknown?.code)
    assert.equal(attack?.message, unknown?.message)
  }
  assert.equal((await identitiesOf(ada.session)).length, 1)
})

test("nothing that opens an account at a provider is stored or logged", async (t) => {
  const server = await startServer(t)
  const { providers } = server
  const secrets = new Map<string, string>()
  const people = { google: "ada@example.test", github: "bea@example.test" }
  for (const [provider, email] of Object.entries(people)) {
    const id = provider === "google" ? "google" : "github"
    const account = providers.addAccount(id, { email })
    for (const outcome of ["works", "fails"]) {
      const started = await server.must("POST", start, {
        body: { provider, returnTo },
      })
      const { url } = z.object({ url: z.string() }).parse(started.data)
      const back = providers.agree(id, url, account)
      // The provider's error may repeat what it was sent.
      if (outcome === "fails") {
        const body = { error: "invalid_client", error_description: back.code }
        const path = id === "google" ? "/token" : "/login/oauth/access_token"
        providers.faults.answers = { [path]: { status: 401, body } }
      }
      const { status, session } = await server.call("POST", finish, {
        headers: started.session,
        body: back,
      })
      providers.faults.answers = {}
      assert.equal(status, outcome === "works" ? 200 : 503)
      const flow = `${provider} sign-in that ${outcome}`
      secrets.set(`code of a ${flow}`, back.code)
      secrets.set(`state of a ${flow}`, back.state)
      const waiting = started.session.cookie.split("=")[1] ?? ""
      secrets.set(`waiting cookie of a ${flow}`, waiting)
      if (outcome === "works") {
        secrets.set(`session of a ${flow}`, session.cookie.split("=")[1] ?? "")
      }
    }
    secrets.set(`${provider} client secret`, providers.options(id).clientSecret)
  }
  for (const { body, authorization } of providers.requests) {
    const verifier = new URLSearchParams(body).get("code_verifier")
    if (verifier) secrets.set(`verifier ${verifier}`, verifier)
    if (authorization) secrets.set("access token", authorization.slice(7))
  }
  assert.ok(secrets.has("access token"))

  const places = {
    log: server.logs.join("\n"),
    database: await server.storedText(),
  }
  assert.ok(places.database.includes(people.google), "Read the wrong files")
  assert.ok(places.log.includes("invalid_client"), "Read the wrong log")
  for (const [place, text] of Object.entries(places)) {
    for (const [name, secret] of secrets) {
      assert.ok(secret.length > 8, name)
      assert.ok(!text.includes(secret), `The ${place} holds the ${name}`)
    }
  }
})

test("a page elsewhere can't start or finish a sign-in for its visitor", async (t) => {
  const server = await startServer(t)
  const account = server.providers.addAccount("google", {
    email: "ada@example.test",
  })
  const { headers, back } = await leaveForGoogle(server, account)
  // The types a form or a script on another site can send without asking.
  for (const type of [
    "text/plain",
    "application/x-www-form-urlencoded",
    "multipart/form-data; boundary=x",
  ]) {
    for (const [path, body] of [
      [start, { provider: "google", returnTo }],
      [finish, back],
      ["/api/v1/auth/set-password", { password }],
    ] as const) {
      const response = await server.call("POST", path, {
        headers: { ...headers, "content-type": type },
        body,
      })
      assert.ok(
        response.status >= 400 && response.status < 500,
        `${path} ${type}`
      )
      assert.equal(response.setCookie, null, `${path} ${type}`)
    }
  }
  await server.must("POST", finish, { headers, body: back })
})
