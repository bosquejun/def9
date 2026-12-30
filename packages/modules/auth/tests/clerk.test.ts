import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import { test, type TestContext } from "node:test"

import auth, { bearer, clerk, session, type AuthOptions } from "@def9/auth"
import { startClerk } from "@def9/test-support"

import { admin, startApp } from "./support/app.ts"
import { openBrowser } from "./support/browser.ts"

const app = "https://app.example.test"
const ada = {
  email: "Ada@Example.test",
  firstName: "Ada",
  lastName: "Lovelace",
}

async function start(
  t: TestContext,
  options: Partial<AuthOptions> = {},
  clerkOptions: Parameters<typeof clerk>[0] = {},
  setup = true
) {
  const service = await startClerk()
  const started = await startApp(
    auth({
      strategies: [session(), bearer()],
      signInWith: [clerk({ ...service.options, ...clerkOptions })],
      ...options,
    }),
    undefined,
    { setup }
  )
  t.after(async () => {
    await started.close()
    await service.close()
  })
  /** Sends a request with a token, as a frontend does. */
  const as = (token: string, path = "/session", method = "GET", body = {}) =>
    started.call(path, {
      method,
      headers: { authorization: `Bearer ${token}` },
      body: method === "GET" ? undefined : body,
    })
  const open = (body: object) =>
    started.call("/token-account", { method: "POST", body })
  return { ...started, service, as, open }
}

test("someone who signed in with Clerk gets an account with their first request", async (t) => {
  const { service, as, errors } = await start(t)
  const id = service.addUser(ada)

  // A page sends several requests at once, and only one account may come of it.
  const answers = await Promise.all(
    Array.from({ length: 5 }, () => as(service.token(id)))
  )
  for (const { status, body } of answers) {
    assert.equal(status, 200)
    assert.equal(body.data.user.email, "ada@example.test")
    assert.equal(body.data.user.name, "Ada Lovelace")
    assert.match(body.data.user.id, /^usr_/)
    assert.equal(body.data.user.id, answers[0].body.data.user.id)
    assert.deepEqual(body.data.roles, ["authenticated"])
  }
  assert.equal(answers[0].cookie, null)
  const asked = () =>
    service.requests.filter((path) => path.startsWith("/v1/users")).length
  assert.equal(asked(), 1)

  // After that Clerk's API isn't needed any more.
  assert.equal((await as(service.token(id))).status, 200)
  assert.equal(asked(), 1)
  const { data } = (await as(service.token(id), "/sign-in-methods")).body
  assert.equal(data.hasPassword, false)
  assert.deepEqual(data.identities[0].provider, { id: "clerk", name: "Clerk" })
  assert.deepEqual(errors, [])
})

test("roles given here count for someone who signs in with Clerk", async (t) => {
  const { app: running, service, as } = await start(t)
  const token = service.token(service.addUser(ada))
  const { user } = (await as(token)).body.data
  assert.equal((await as(token, "/roles")).status, 403)
  const api = running.api(auth).asSystem("test")
  const { data: roles } = await api.listRoleChoices({})
  const role = roles.find(({ name }) => name === "system_admin")
  assert.ok(role)
  await api.assignRole({ userId: user.id, roleId: role.id })
  assert.equal((await as(token, "/roles")).status, 200)
})

test("only current session tokens of this Clerk app count", async (t) => {
  const { service, as, errors } = await start(
    t,
    {},
    { authorizedParties: [app] }
  )
  const id = service.addUser(ada)
  const now = Math.floor(Date.now() / 1000)
  const valid = service.token(id)
  assert.equal((await as(valid)).status, 200)
  assert.equal((await as(service.token(id, { azp: undefined }))).status, 200)

  const forged = (() => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 })
    const content = valid.split(".").slice(0, 2).join(".")
    return `${content}.${sign("sha256", Buffer.from(content), privateKey).toString("base64url")}`
  })()
  const refused = {
    "signed by someone else": forged,
    unsigned: service.token(id, {}, { alg: "none" }).replace(/[^.]+$/, ""),
    "with a shared secret": service.token(id, {}, { alg: "HS256" }),
    expired: service.token(id, { exp: now - 60 }),
    "without an end": service.token(id, { exp: undefined }),
    "not valid yet": service.token(id, { nbf: now + 60 }),
    "from another issuer": service.token(id, {
      iss: "https://clerk.evil.test",
    }),
    "for another frontend": service.token(id, { azp: "https://evil.test" }),
    "from a JWT template": service.token(id, { sid: undefined }),
    "for an OAuth app": service.token(id, {}, { typ: "at+jwt" }),
    "of a session that isn't done": service.token(id, { sts: "pending" }),
    "of a machine": service.token("mch_1"),
    "not a token": "a.b.c",
  }
  for (const [what, token] of Object.entries(refused)) {
    assert.equal((await as(token)).status, 401, what)
  }
  assert.deepEqual(errors, [])
})

test("Clerk's cookie only counts once the app names its frontends", async (t) => {
  for (const authorizedParties of [undefined, [app]]) {
    const { call, service } = await start(t, {}, { authorizedParties })
    const token = service.token(service.addUser(ada))
    const read = (cookie: string) => call("/session", { headers: { cookie } })
    const expected = authorizedParties ? 200 : 401
    assert.equal((await read(`a=b; __session=${token}`)).status, expected)
    assert.equal(
      (await read(`__session=${token}; __session=${token}`)).status,
      401
    )
  }
})

test("a matching email address never opens someone's account", async (t) => {
  const { service, as, open, call, logged } = await start(t)
  await call("/sign-up", {
    method: "POST",
    body: { email: ada.email, password: "a long password" },
  })
  const token = service.token(service.addUser(ada))
  const before = service.requests.length
  for (let count = 0; count < 3; count += 1) {
    assert.equal((await as(token)).status, 401)
  }
  // Public operations go on working for them.
  assert.equal((await as(token, "/setup")).status, 200)
  const asked = service.requests.slice(before)
  assert.equal(asked.filter((path) => path.startsWith("/v1")).length, 1)
  const warned = logged("warn").at(-1)
  assert.equal((warned?.fields as { reason?: string }).reason, "EMAIL_TAKEN")
  const { status, body } = await open({ token })
  assert.equal(status, 409)
  assert.equal(body.error.code, "EMAIL_TAKEN")
})

test("someone connects Clerk to the account they have", async (t) => {
  const { service, as, call, ...rest } = await start(t)
  const browser = openBrowser({ ...rest, call })
  await browser.must("/sign-in", "POST", admin)
  const id = service.addUser({ email: admin.email })
  const token = service.token(id)
  const path = "/token-account/connect"
  assert.equal((await as(token)).status, 401)

  assert.equal(
    (await browser.refused(path, "POST", { token: "nonsense" })).code,
    "INVALID_TOKEN"
  )
  const methods = await browser.must(path, "POST", { token })
  assert.equal(methods.identities[0].provider.id, "clerk")
  const { body } = await as(token)
  assert.equal(body.data.user.email, admin.email)
  assert.ok(body.data.roles.includes("system_admin"))

  // Without a cookie session there's no recent sign-in to go by.
  const other = service.token(service.addUser(ada))
  const refused = await as(token, path, "POST", { token: other })
  assert.equal(refused.body.error.code, "RECENT_SIGN_IN_REQUIRED")

  // Someone else's Clerk account stays theirs.
  assert.equal((await as(other)).status, 200)
  assert.equal(
    (await browser.refused(path, "POST", { token: other })).code,
    "IDENTITY_TAKEN"
  )
  // A password reset takes Clerk away again, like every other way in.
  const { data } = await rest.app
    .api(auth)
    .asSystem("test")
    .createResetToken({ userId: body.data.user.id })
  await call("/reset-password", {
    method: "POST",
    body: { token: data.token, password: "another password" },
  })
  assert.equal((await as(token)).status, 401)
})

test("Clerk has a sign-up setting of its own", async (t) => {
  const closed = await start(t, { signUp: false })
  const token = closed.service.token(closed.service.addUser(ada))
  assert.equal((await closed.as(token)).status, 200)

  const invited = await start(t, {}, { signUp: false })
  const newcomer = invited.service.token(invited.service.addUser(ada))
  assert.equal((await invited.as(newcomer)).status, 401)
  const { body } = await invited.open({ token: newcomer })
  assert.equal(body.error.code, "SIGN_UP_DISABLED")
})

test("nobody gets an account before the first admin", async (t) => {
  const { service, as, open } = await start(t, {}, {}, false)
  const token = service.token(service.addUser(ada))
  assert.equal((await as(token)).status, 401)
  assert.equal((await as(token, "/setup")).status, 200)
  assert.equal((await open({ token })).body.error.code, "SETUP_REQUIRED")
})

test("an account needs an address that Clerk checked", async (t) => {
  const { service, open } = await start(t)
  for (const user of [{ email: null }, { ...ada, verified: false }]) {
    const token = service.token(service.addUser(user))
    assert.equal((await open({ token })).body.error.code, "EMAIL_NOT_VERIFIED")
  }
  const removed = service.addUser(ada)
  service.removeUser(removed)
  const { body } = await open({ token: service.token(removed) })
  assert.equal(body.error.code, "INVALID_TOKEN")
})

test("an outage at Clerk doesn't look like being signed out", async (t) => {
  const { service, as, open, logged } = await start(t)
  const token = service.token(service.addUser(ada))
  service.faults.answers["/.well-known"] = { status: 503, body: {} }
  assert.equal((await as(token)).status, 500)
  assert.equal((await open({ token })).body.error.code, "PROVIDER_UNAVAILABLE")

  service.faults.answers = { "/v1": { status: 401, body: { errors: [] } } }
  assert.equal((await as(token)).status, 500)
  assert.equal((await open({ token })).body.error.code, "PROVIDER_UNAVAILABLE")
  assert.doesNotMatch(JSON.stringify(logged("error")), /sk_test|eyJ/)

  service.faults.answers = {}
  assert.equal((await as(token)).status, 200)
})

test("API keys and Clerk's tokens work next to each other", async (t) => {
  const { app: running, service, as } = await start(t)
  const { data } = await running
    .api(auth)
    .asSystem("test")
    .createApiKey({ name: "CI", roleIds: [] })
  assert.equal((await as(data.key)).body.error.code, "SIGN_IN_REQUIRED")
  assert.equal((await as(service.token(service.addUser(ada)))).status, 200)
})

test("clerk() checks its keys when the app starts", async (t) => {
  const { options } = await startClerk().then(async (service) => {
    await service.close()
    return service
  })
  const { publishableKey, secretKey } = options
  assert.throws(() => clerk({ publishableKey }), /DEF9_AUTH_CLERK_SECRET_KEY/)
  assert.throws(() => clerk({ secretKey }), /DEF9_AUTH_CLERK_PUBLISHABLE_KEY/)
  assert.throws(
    () => clerk({ publishableKey: "pk_test_nonsense", secretKey }),
    /publishable key/
  )
  assert.throws(
    () => clerk({ publishableKey, secretKey: "sk_live_x" }),
    /sk_test_/
  )
  assert.throws(
    () => clerk({ authorizedParties: ["https://app.example.test/"] }),
    /without a path/
  )
  const { logged, call } = await startApp(auth({ signInWith: [clerk()] })).then(
    (started) => {
      t.after(() => started.close())
      return started
    }
  )
  assert.ok(
    logged("warn").some(({ message }) =>
      message.startsWith("Nobody can sign in with Clerk yet")
    )
  )
  const { body } = await call("/token-account", {
    method: "POST",
    body: { token: "x" },
  })
  assert.equal(body.error.code, "PROVIDER_NOT_FOUND")
})
