import assert from "node:assert/strict"
import { test } from "node:test"

import { bearer, session } from "@def9/auth"
import type { ProviderId } from "@def9/test-support"

import { admin } from "./support/app.ts"
import {
  finish,
  openBrowser,
  returnTo,
  signInWith,
  startWithProviders,
} from "./support/browser.ts"

const both: ProviderId[] = ["google", "github"]
const ada = { email: "Ada@Example.test", name: " Ada Lovelace " }

for (const provider of both) {
  test(`someone who signs in with ${provider} gets an account the first time`, async (t) => {
    const app = await startWithProviders()
    t.after(() => app.close())
    const account = app.providers.addAccount(provider, ada)
    const browser = openBrowser(app)

    assert.deepEqual(await browser.must("/sign-in-providers"), [
      { id: "google", name: "Google" },
      { id: "github", name: "GitHub" },
    ])
    const back = await browser.visit(app, provider, account)
    // The cookie that waits for them to come back is no session.
    assert.match(browser.cookie ?? "", /^__Host-def9_session=[\w-]{43}$/)
    const waiting = browser.cookie
    assert.equal((await browser.refused("/session")).code, "UNAUTHENTICATED")

    const signedIn = await browser.must(finish, "POST", back)
    assert.equal(signedIn.user.email, "ada@example.test")
    assert.equal(signedIn.user.name, "Ada Lovelace")
    assert.deepEqual(signedIn.roles, ["authenticated"])
    assert.notEqual(browser.cookie, waiting)
    assert.deepEqual(await browser.must("/session"), signedIn)

    // Next time it's the same account, on another device too.
    const phone = openBrowser(app)
    const again = await signInWith(app, phone, provider, account)
    assert.equal(again.user.id, signedIn.user.id)
    const methods = await phone.must("/sign-in-methods")
    assert.equal(methods.hasPassword, false)
    assert.equal(methods.identities.length, 1)
    assert.match(methods.identities[0].id, /^idn_/)
    assert.equal(methods.identities[0].provider.id, provider)
    assert.equal(methods.identities[0].email, ada.email)
    assert.deepEqual(app.errors, [])
    assert.deepEqual(app.logged("error"), [])
  })

  test(`a code from ${provider} only works in the sign-in it was issued for`, async (t) => {
    const app = await startWithProviders()
    t.after(() => app.close())
    const victim = app.providers.addAccount(provider, ada)
    const eve = app.providers.addAccount(provider, {
      email: "eve@example.test",
    })

    const browser = openBrowser(app)
    const stolen = await browser.visit(app, provider, victim)
    // Eve has the address the victim came back to, but not their browser.
    const attacker = openBrowser(app)
    const asked = () => app.providers.requests.length
    assert.equal(
      (await attacker.refused(finish, "POST", stolen)).code,
      "SIGN_IN_EXPIRED"
    )
    const own = await attacker.visit(app, provider, eve)
    assert.equal(
      (await attacker.refused(finish, "POST", stolen)).code,
      "SIGN_IN_EXPIRED"
    )
    assert.equal(asked(), 0)
    // With a sign-in of her own, the provider sees that the code isn't for it.
    const mixed = { state: own.state, code: stolen.code }
    assert.equal(
      (await attacker.refused(finish, "POST", mixed)).code,
      "SIGN_IN_EXPIRED"
    )
    assert.equal(asked(), 1)
    assert.equal((await attacker.refused("/session")).code, "UNAUTHENTICATED")
    // Nor can she sign the victim in to her own account with an address of hers.
    assert.equal(
      (await browser.refused(finish, "POST", own)).code,
      "SIGN_IN_EXPIRED"
    )
  })
}

test("a sign-in works once, unchanged, and for ten minutes", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const account = app.providers.addAccount("google", ada)
  const browser = openBrowser(app)

  const first = await browser.visit(app, "google", account)
  const [payload = "", signature = ""] = first.state.split(".")
  const flow = JSON.parse(Buffer.from(payload, "base64url").toString())
  assert.deepEqual(Object.keys(flow).sort(), [
    "connect",
    "expiresAt",
    "id",
    "provider",
    "returnTo",
  ])
  const other = Buffer.from(
    JSON.stringify({ ...flow, provider: "github" })
  ).toString("base64url")
  for (const state of [
    `${other}.${signature}`,
    `${payload}.${signature.slice(1)}`,
    `${first.state}.x`,
    payload,
    "nonsense",
  ]) {
    const error = await browser.refused(finish, "POST", { ...first, state })
    assert.equal(error.code, "SIGN_IN_EXPIRED")
  }
  await browser.must(finish, "POST", first)
  const repeated = await browser.refused(finish, "POST", first)
  assert.equal(repeated.code, "SIGN_IN_EXPIRED")
  assert.ok(await browser.must("/session"))

  // Starting again replaces what the same browser started before.
  const visitor = openBrowser(app)
  const earlier = await visitor.visit(app, "google", account)
  const later = await visitor.visit(app, "google", account)
  assert.equal(
    (await visitor.refused(finish, "POST", earlier)).code,
    "SIGN_IN_EXPIRED"
  )
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 10 * 60_000 + 1 })
  assert.equal(
    (await visitor.refused(finish, "POST", later)).code,
    "SIGN_IN_EXPIRED"
  )
})

test("an email address alone never opens the account that has it", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const owner = openBrowser(app)
  await owner.must("/sign-up", "POST", {
    email: "ada@example.test",
    password: "correct horse",
  })

  const browser = openBrowser(app)
  const taken = await browser.refused(
    finish,
    "POST",
    await browser.visit(app, "google", providers.addAccount("google", ada))
  )
  assert.equal(taken.code, "EMAIL_TAKEN")
  assert.match(taken.message, /Sign in to it, then connect Google/)

  // An address the provider didn't check says nothing about who has it.
  for (const provider of both) {
    for (const details of [
      { email: "ada@example.test", emailVerified: false },
      { email: "new@example.test", emailVerified: false },
      { email: null },
    ]) {
      const account = providers.addAccount(provider, details)
      const back = await browser.visit(app, provider, account)
      const error = await browser.refused(finish, "POST", back)
      assert.equal(error.code, "EMAIL_NOT_VERIFIED")
    }
  }
  assert.equal((await browser.refused("/session")).code, "UNAUTHENTICATED")
})

test("the provider's own ID tells people apart, whatever their address", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const account = providers.addAccount("github", ada)
  const browser = openBrowser(app)
  const { user } = await signInWith(app, browser, "github", account)

  // They move to a new address, which the provider hasn't checked yet.
  account.email = "ada@new.test"
  account.emailVerified = false
  const moved = await signInWith(app, browser, "github", account)
  assert.equal(moved.user.id, user.id)
  assert.equal(moved.user.email, "ada@example.test")
  const { identities } = await browser.must("/sign-in-methods")
  assert.equal(identities[0].email, null)

  // Someone else who has the old address now doesn't get their account.
  const stranger = providers.addAccount("github", ada)
  const other = openBrowser(app)
  const back = await other.visit(app, "github", stranger)
  assert.equal((await other.refused(finish, "POST", back)).code, "EMAIL_TAKEN")
})

test("turning sign-up off keeps newcomers out, and lets known people in", async (t) => {
  const app = await startWithProviders({ signUp: false })
  t.after(() => app.close())
  const { providers } = app
  const stranger = providers.addAccount("google", { email: "eve@example.test" })
  const browser = openBrowser(app)
  const back = await browser.visit(app, "google", stranger)
  const refused = await browser.refused(finish, "POST", back)
  assert.equal(refused.code, "SIGN_UP_DISABLED")

  const boss = openBrowser(app)
  await boss.must("/sign-in", "POST", admin)
  const known = providers.addAccount("google", { email: "boss@home.test" })
  await boss.must(
    finish,
    "POST",
    await boss.visit(app, "google", known, "/identities/connect")
  )
  const signedIn = await signInWith(app, openBrowser(app), "google", known)
  assert.equal(signedIn.user.email, admin.email)
  assert.deepEqual(signedIn.roles, ["authenticated", "system_admin"])
})

test("two tabs that finish at once sign in to one account", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  for (const provider of both) {
    const email = `${provider}@example.test`
    const account = app.providers.addAccount(provider, { email })
    const tabs = Array.from({ length: 4 }, () => openBrowser(app))
    const back: { state: string; code: string }[] = []
    for (const tab of tabs) back.push(await tab.visit(app, provider, account))
    const signedIn = await Promise.all(
      tabs.map((tab, index) => tab.must(finish, "POST", back[index]))
    )
    assert.equal(new Set(signedIn.map(({ user }) => user.id)).size, 1)
  }
  assert.deepEqual(app.errors, [])
})

test("sign-in with a provider waits for the first system admin", async (t) => {
  const app = await startWithProviders({}, { setup: false })
  t.after(() => app.close())
  const browser = openBrowser(app)
  const start = { provider: "google", returnTo }
  assert.equal(
    (await browser.refused("/provider-sign-in", "POST", start)).code,
    "SETUP_REQUIRED"
  )
  assert.equal(
    (await browser.refused(finish, "POST", { state: "a.b", code: "c" })).code,
    "SETUP_REQUIRED"
  )
  assert.equal(browser.cookie, undefined)
})

test("people are only sent to a provider the app has, and back to a proper address", async (t) => {
  const app = await startWithProviders({ strategies: [bearer(), session()] })
  t.after(() => app.close())
  const browser = openBrowser(app)
  const start = "/provider-sign-in"
  const unknown = { provider: "gitlab", returnTo }
  assert.equal(
    (await browser.refused(start, "POST", unknown)).code,
    "PROVIDER_NOT_FOUND"
  )
  for (const address of [
    "/sign-in",
    "ftp://example.test/",
    "http://example.test/",
    "https://me:secret@example.test/",
    "https://example.test/#here",
  ]) {
    const error = await browser.refused(start, "POST", {
      provider: "google",
      returnTo: address,
    })
    assert.equal(error.code, "VALIDATION_FAILED", address)
  }
  const local = { provider: "google", returnTo: "http://localhost:3000/back" }
  const { url } = await browser.must(start, "POST", local)
  // The provider only sends people to addresses the app registered.
  const account = app.providers.addAccount("google", ada)
  assert.throws(() => app.providers.agree("google", url, account), /registered/)
})
