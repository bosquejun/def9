import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import auth, {
  bearer,
  clerk,
  google,
  session,
  type AuthOptions,
} from "@def9/auth"
import { startClerk } from "@def9/test-support"

import { admin, startApp } from "./support/app.ts"
import { finish, openBrowser, returnTo } from "./support/browser.ts"

const ada = {
  email: "ada@example.test",
  firstName: "Ada",
  lastName: "Lovelace",
}

/** Starts an app whose admin has a button for Clerk. */
async function start(
  t: TestContext,
  options: Partial<AuthOptions> = {},
  clerkOptions: Parameters<typeof clerk>[0] = {}
) {
  const service = await startClerk()
  const app = await startApp(
    auth({
      signInWith: [
        clerk({ ...service.options, ...service.client, ...clerkOptions }),
      ],
      ...options,
    })
  )
  t.after(async () => {
    await app.close()
    await service.close()
  })
  return {
    ...app,
    service,
    /** Opens Clerk's page and agrees there, up to where the browser returns. */
    async visit(
      browser: ReturnType<typeof openBrowser>,
      id: string,
      path = "/provider-sign-in"
    ) {
      const { url } = await browser.must(path, "POST", {
        provider: "clerk",
        returnTo,
      })
      return { url: new URL(url), back: service.agree(url, id) }
    },
    as: (token: string) =>
      app.call("/session", { headers: { authorization: `Bearer ${token}` } }),
  }
}

test("the button and the token open the same account", async (t) => {
  const app = await start(t)
  const { data } = (await app.call("/sign-in-providers")).body
  assert.deepEqual(data, [{ id: "clerk", name: "Clerk" }])

  const id = app.service.addUser(ada)
  const browser = openBrowser(app)
  const { url, back } = await app.visit(browser, id)
  assert.equal(url.pathname, "/oauth/authorize")
  assert.equal(url.searchParams.get("scope"), "openid email profile")
  const { user } = await browser.must(finish, "POST", back)
  assert.equal(user.email, ada.email)
  assert.equal(user.name, "Ada Lovelace")
  // A session of the app's own, so Clerk isn't asked again.
  assert.equal((await browser.must("/session")).user.id, user.id)

  const { body } = await app.as(app.service.token(id))
  assert.equal(body.data.user.id, user.id)
  // The code only works once.
  assert.equal(
    (await browser.refused(finish, "POST", back)).code,
    "SIGN_IN_EXPIRED"
  )
})

test("the first admin connects Clerk, even with the same address", async (t) => {
  const app = await start(t)
  const id = app.service.addUser({ email: admin.email })
  const stranger = openBrowser(app)
  const { back } = await app.visit(stranger, id)
  assert.equal(
    (await stranger.refused(finish, "POST", back)).code,
    "EMAIL_TAKEN"
  )

  const browser = openBrowser(app)
  await browser.must("/sign-in", "POST", admin)
  const visit = await app.visit(browser, id, "/identities/connect")
  await browser.must(finish, "POST", visit.back)
  const { body } = await app.as(app.service.token(id))
  assert.equal(body.data.user.email, admin.email)
  assert.ok(body.data.roles.includes("system_admin"))
})

test("the button follows the signUp of clerk()", async (t) => {
  const closed = await start(t, { signUp: false })
  const browser = openBrowser(closed)
  const { back } = await closed.visit(browser, closed.service.addUser(ada))
  assert.deepEqual((await browser.must(finish, "POST", back)).roles, [
    "authenticated",
  ])

  const invited = await start(t, {}, { signUp: false })
  const other = openBrowser(invited)
  const visit = await invited.visit(other, invited.service.addUser(ada))
  assert.equal(
    (await other.refused(finish, "POST", visit.back)).code,
    "SIGN_UP_DISABLED"
  )
})

test("only an ID token for this sign-in counts", async (t) => {
  const app = await start(t)
  const id = app.service.addUser(ada)
  const wrong = [
    { iss: "https://clerk.evil.test" },
    { aud: "another-app" },
    { nonce: "another" },
    { exp: 1 },
  ]
  for (const claims of wrong) {
    app.service.faults.idToken = claims
    const browser = openBrowser(app)
    const { back } = await app.visit(browser, id)
    const { code } = await browser.refused(finish, "POST", back)
    assert.equal(code, "PROVIDER_UNAVAILABLE", JSON.stringify(claims))
  }
  app.service.faults.idToken = { email_verified: false }
  const browser = openBrowser(app)
  const { back } = await app.visit(browser, id)
  assert.equal(
    (await browser.refused(finish, "POST", back)).code,
    "EMAIL_NOT_VERIFIED"
  )
})

test("without an OAuth application there's no button, and tokens still work", async (t) => {
  const none = { clientId: undefined, clientSecret: undefined }
  const app = await start(t, {}, none)
  assert.deepEqual((await app.call("/sign-in-providers")).body.data, [])
  const { code } = await openBrowser(app).refused("/provider-sign-in", "POST", {
    provider: "clerk",
    returnTo,
  })
  assert.equal(code, "PROVIDER_NOT_FOUND")
  const token = app.service.token(app.service.addUser(ada))
  assert.equal((await app.as(token)).status, 200)
  assert.ok(
    !app.logged("warn").some(({ message }) => message.includes("Clerk"))
  )
})

test("an app without sessions takes tokens and has no button", async (t) => {
  const app = await start(t, { strategies: [bearer()] })
  assert.deepEqual((await app.call("/sign-in-providers")).body.data, [])
  const token = app.service.token(app.service.addUser(ada))
  assert.equal((await app.as(token)).status, 200)
  assert.throws(
    () => auth({ strategies: [bearer()], signInWith: [clerk(), google()] }),
    /Add session\(\)/
  )
})

test("a session here counts before a token from Clerk", async (t) => {
  const app = await start(t, { strategies: [session()] })
  const browser = openBrowser(app)
  await browser.must("/sign-in", "POST", admin)
  const { body } = await app.call("/session", {
    headers: {
      cookie: browser.cookie ?? "",
      authorization: `Bearer ${app.service.token(app.service.addUser(ada))}`,
    },
  })
  assert.equal(body.data.user.email, admin.email)
})

test("clerk() checks the settings of its button", () => {
  assert.throws(
    () => clerk({ clientId: "app" }),
    /DEF9_AUTH_CLERK_CLIENT_SECRET/
  )
  assert.throws(
    () => clerk({ clientSecret: "secret" }),
    /DEF9_AUTH_CLERK_CLIENT_ID/
  )
  assert.throws(
    () => clerk({ clientId: "app", clientSecret: "secret" }),
    /DEF9_AUTH_CLERK_PUBLISHABLE_KEY/
  )
})
