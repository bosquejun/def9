import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth, { basic, bearer, session } from "@def9/auth"

import { admin, startApp } from "./support/app.ts"
import {
  finish,
  openBrowser,
  returnTo,
  signInWith,
  startWithProviders,
  type Browser,
} from "./support/browser.ts"

const ada = { email: "ada@example.test", password: "correct horse" }
const connect = "/identities/connect"
const minute = 60_000

type Methods = {
  hasPassword: boolean
  identities: { id: string; provider: { id: string; name: string } }[]
}
const methodsOf = (browser: Browser): Promise<Methods> =>
  browser.must("/sign-in-methods")

test("someone with a password connects an account elsewhere, and signs in with either", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const browser = openBrowser(app)
  const { user } = await browser.must("/sign-up", "POST", ada)
  // The address there may be another one, and needn't be checked.
  const work = providers.addAccount("google", {
    email: "ada@work.test",
    emailVerified: false,
  })

  const cookie = browser.cookie
  const back = await browser.visit(app, "google", work, connect)
  const connected = await browser.must(finish, "POST", back)
  assert.equal(connected.user.id, user.id)
  // They stay signed in on the session they had.
  assert.equal(browser.cookie, cookie)
  const methods = await methodsOf(browser)
  assert.equal(methods.hasPassword, true)
  assert.deepEqual(
    methods.identities.map(({ provider }) => provider),
    [{ id: "google", name: "Google" }]
  )

  const phone = openBrowser(app)
  assert.equal((await signInWith(app, phone, "google", work)).user.id, user.id)
  assert.equal((await phone.must("/sign-in", "POST", ada)).user.id, user.id)

  // Connecting it again changes nothing. Nobody else can have it.
  const again = await browser.visit(app, "google", work, connect)
  await browser.must(finish, "POST", again)
  assert.equal((await methodsOf(browser)).identities.length, 1)
  const other = openBrowser(app)
  await other.must("/sign-in", "POST", admin)
  const theirs = await other.visit(app, "google", work, connect)
  const taken = await other.refused(finish, "POST", theirs)
  assert.equal(taken.code, "IDENTITY_TAKEN")
  assert.deepEqual((await methodsOf(other)).identities, [])
  assert.deepEqual(app.errors, [])
})

test("adding a way to sign in takes a recent sign-in on the same session", async (t) => {
  const app = await startWithProviders({
    strategies: [session(), bearer(), basic()],
  })
  t.after(() => app.close())
  const account = app.providers.addAccount("github", { email: "a@work.test" })
  const browser = openBrowser(app)
  await browser.must("/sign-up", "POST", ada)
  const start = { provider: "github", returnTo }
  const early = await browser.visit(app, "github", account, connect)

  const now = Date.now()
  t.mock.timers.enable({ apis: ["Date"], now: now + 16 * minute })
  // Whoever has only the cookie by now can't add a way in that outlasts it.
  for (const [path, body] of [
    [connect, start],
    ["/set-password", { password: "another password" }],
  ] as const) {
    const error = await browser.refused(path, "POST", body)
    const expected =
      path === connect ? "RECENT_SIGN_IN_REQUIRED" : "PASSWORD_SET"
    assert.equal(error.code, expected)
  }
  assert.equal(
    (await browser.refused(finish, "POST", early)).code,
    "SIGN_IN_EXPIRED"
  )
  await browser.must("/sign-in", "POST", ada)
  const back = await browser.visit(app, "github", account, connect)

  // Signing out on the way ends it too, even with the cookie from before.
  const copy = openBrowser(app)
  copy.take(browser)
  await browser.must("/sign-out", "POST")
  assert.equal(
    (await copy.refused(finish, "POST", back)).code,
    "RECENT_SIGN_IN_REQUIRED"
  )

  // Credentials without a session have nothing to come back to.
  const { cookie } = await app.call("/sign-in", { method: "POST", body: admin })
  const { body: created } = await app.call("/api-keys", {
    method: "POST",
    body: { name: "robot" },
    headers: { cookie: cookie?.split(";")[0] ?? "" },
  })
  const key = `Bearer ${created.data.key}`
  const encoded = Buffer.from(`${ada.email}:${ada.password}`).toString("base64")
  for (const [authorization, expected] of [
    [key, "SIGN_IN_REQUIRED"],
    [`Basic ${encoded}`, "RECENT_SIGN_IN_REQUIRED"],
  ]) {
    const { body } = await app.call(connect, {
      method: "POST",
      body: start,
      headers: { authorization },
    })
    assert.equal(body.error.code, expected)
  }
})

test("an account isn't connected once its session ends on the way back", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const browser = openBrowser(app)
  await browser.must("/sign-up", "POST", ada)
  const account = providers.addAccount("google", { email: "a@home.test" })
  const back = await browser.visit(app, "google", account, connect)
  const copy = openBrowser(app)
  copy.take(browser)

  // The app has checked the session already, and waits for Google.
  providers.faults.meanwhile = () => browser.must("/sign-out", "POST")
  assert.equal(
    (await copy.refused(finish, "POST", back)).code,
    "RECENT_SIGN_IN_REQUIRED"
  )
  await browser.must("/sign-in", "POST", ada)
  assert.deepEqual((await methodsOf(browser)).identities, [])
  assert.deepEqual(app.errors, [])
})

test("a password reset disconnects every account, and lets its owner start over", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const browser = openBrowser(app)
  const google = providers.addAccount("google", { email: ada.email })
  const { user } = await signInWith(app, browser, "google", google)
  const github = providers.addAccount("github", { email: "a@home.test" })
  const back = await browser.visit(app, "github", github, connect)
  await browser.must(finish, "POST", back)

  const staff = openBrowser(app)
  await staff.must("/sign-in", "POST", admin)
  const { token } = await staff.must("/password-resets", "POST", {
    userId: user.id,
  })
  const { password } = ada
  const reset = { token, password: "short" }
  // One that is refused changes nothing.
  assert.equal(
    (await browser.refused("/reset-password", "POST", reset)).code,
    "WEAK_PASSWORD"
  )
  assert.equal((await methodsOf(browser)).identities.length, 2)
  await browser.must("/reset-password", "POST", { token, password })
  assert.deepEqual(await methodsOf(browser), {
    hasPassword: true,
    identities: [],
  })

  const visitor = openBrowser(app)
  const answer = await visitor.visit(app, "google", google)
  assert.equal(
    (await visitor.refused(finish, "POST", answer)).code,
    "EMAIL_TAKEN"
  )
  // The reset signed them in, so they can connect it again at once.
  const again = await browser.visit(app, "google", google, connect)
  await browser.must(finish, "POST", again)
  const phone = openBrowser(app)
  assert.equal(
    (await signInWith(app, phone, "google", google)).user.id,
    user.id
  )
  assert.deepEqual(app.errors, [])
})

test("an account that two people connect at once goes to one of them", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const account = app.providers.addAccount("google", { email: "a@home.test" })
  const browser = openBrowser(app)
  await browser.must("/sign-up", "POST", ada)
  const other = openBrowser(app)
  await other.must("/sign-in", "POST", admin)

  // Ada does it in two tabs.
  const answers = await Promise.all(
    [browser, browser, other].map(async (who) =>
      who.call(finish, "POST", await who.visit(app, "google", account, connect))
    )
  )
  const [tab, secondTab, theirs] = answers.map(({ status }) => status)
  assert.equal(tab, secondTab)
  assert.deepEqual([tab, theirs].sort(), [200, 409])
  const connected = await Promise.all([browser, other].map(methodsOf))
  assert.deepEqual(
    connected.map(({ identities }) => identities.length),
    tab === 200 ? [1, 0] : [0, 1]
  )
  assert.deepEqual(app.errors, [])
})

test("the last way to sign in stays until there is another", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const browser = openBrowser(app)
  const { user } = await signInWith(
    app,
    browser,
    "google",
    providers.addAccount("google", { email: ada.email })
  )
  const [google] = (await methodsOf(browser)).identities
  const remove = (id: string) => browser.call(`/identities/${id}`, "DELETE")
  assert.equal((await remove(google.id)).body.error.code, "LAST_SIGN_IN_METHOD")

  // Someone else's connection looks like one that isn't there.
  const other = openBrowser(app)
  await other.must("/sign-in", "POST", admin)
  for (const id of [google.id, "idn_missing", "nonsense"]) {
    const { status, body } = await other.call(`/identities/${id}`, "DELETE")
    assert.equal(status, 404)
    assert.equal(body.error.code, "IDENTITY_NOT_FOUND")
  }

  const weak = { password: "short" }
  assert.equal(
    (await browser.refused("/set-password", "POST", weak)).code,
    "WEAK_PASSWORD"
  )
  const first = { password: ada.password }
  await browser.must("/set-password", "POST", first)
  assert.equal(
    (await browser.refused("/set-password", "POST", first)).code,
    "PASSWORD_SET"
  )
  assert.equal((await remove(google.id)).status, 200)
  assert.deepEqual(await methodsOf(browser), {
    hasPassword: true,
    identities: [],
  })
  assert.equal(
    (await openBrowser(app).must("/sign-in", "POST", ada)).user.id,
    user.id
  )
  assert.deepEqual(app.errors, [])
})

test("a first password takes a recent sign-in", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const browser = openBrowser(app)
  const account = app.providers.addAccount("google", { email: ada.email })
  await signInWith(app, browser, "google", account)
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 16 * minute })
  // Whoever has only the cookie by now can't choose a password that outlasts it.
  const { password } = ada
  const refused = await browser.refused("/set-password", "POST", { password })
  assert.equal(refused.code, "RECENT_SIGN_IN_REQUIRED")
  assert.equal((await methodsOf(browser)).hasPassword, false)
  await signInWith(app, browser, "google", account)
  await browser.must("/set-password", "POST", { password })
  assert.equal((await methodsOf(browser)).hasPassword, true)
})

test("removing two connections at once leaves one", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const browser = openBrowser(app)
  const google = providers.addAccount("google", { email: ada.email })
  await signInWith(app, browser, "google", google)
  const github = providers.addAccount("github", { email: "a@home.test" })
  const back = await browser.visit(app, "github", github, connect)
  await browser.must(finish, "POST", back)

  const { identities } = await methodsOf(browser)
  assert.equal(identities.length, 2)
  const removed = await Promise.all(
    identities.map(({ id }) => browser.call(`/identities/${id}`, "DELETE"))
  )
  assert.deepEqual(removed.map(({ status }) => status).sort(), [200, 409])
  assert.equal((await methodsOf(browser)).identities.length, 1)
  assert.deepEqual(app.errors, [])
})

test("only one of several first passwords sent at once is stored", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const browser = openBrowser(app)
  const account = app.providers.addAccount("google", { email: ada.email })
  await signInWith(app, browser, "google", account)
  const passwords = ["first password", "second password", "third password"]
  const answers = await Promise.all(
    passwords.map((password) =>
      browser.call("/set-password", "POST", { password })
    )
  )
  const statuses = answers.map(({ status }) => status)
  assert.deepEqual([...statuses].sort(), [200, 409, 409])
  const password = passwords[statuses.indexOf(200)]
  await openBrowser(app).must("/sign-in", "POST", { ...ada, password })
  assert.deepEqual(app.errors, [])
})

test("a connection to a provider the app dropped is no way to sign in", async (t) => {
  const shared = mkdtempSync(join(tmpdir(), "def9-auth-"))
  t.after(() => rmSync(shared, { recursive: true, force: true }))
  const before = await startWithProviders({}, { shared })
  const browser = openBrowser(before)
  const account = before.providers.addAccount("google", { email: ada.email })
  await signInWith(before, browser, "google", account)
  const github = before.providers.addAccount("github", { email: "a@b.test" })
  const back = await browser.visit(before, "github", github, connect)
  await browser.must(finish, "POST", back)
  await before.close()

  const after = await startApp(auth(), shared)
  t.after(() => after.close())
  const later = openBrowser(after)
  later.take(browser)
  const { identities } = await methodsOf(later)
  assert.deepEqual(
    identities.map(({ provider }) => provider.name),
    ["google", "github"]
  )
  const { body } = await later.call(`/identities/${identities[0].id}`, "DELETE")
  assert.equal(body.error.code, "LAST_SIGN_IN_METHOD")
})
