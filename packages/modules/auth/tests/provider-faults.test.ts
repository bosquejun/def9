import assert from "node:assert/strict"
import { test } from "node:test"

import auth, { bearer, github, google } from "@def9/auth"
import { defineConfig } from "@def9/core"
import type { ProviderId } from "@def9/test-support"

import { startApp } from "./support/app.ts"
import {
  finish,
  openBrowser,
  returnTo,
  signInWith,
  startWithProviders,
} from "./support/browser.ts"

const variables = [
  "DEF9_AUTH_GOOGLE_CLIENT_ID",
  "DEF9_AUTH_GOOGLE_CLIENT_SECRET",
  "DEF9_AUTH_GITHUB_CLIENT_ID",
  "DEF9_AUTH_GITHUB_CLIENT_SECRET",
]
const ada = { email: "ada@example.test", name: "Ada" }

/** Answers that aren't what each provider documents, by the path they come from. */
const oddAnswers: [ProviderId, path: string, status: number, body: unknown][] =
  [
    ["google", "/token", 200, {}],
    ["google", "/token", 200, { id_token: "not.a-token" }],
    ["google", "/token", 401, { error: "invalid_client" }],
    ["github", "/login/oauth/access_token", 404, { error: "Not Found" }],
    [
      "github",
      "/login/oauth/access_token",
      200,
      { error: "incorrect_client_credentials", error_description: "Wrong" },
    ],
    ["github", "/user", 500, { message: "Server Error" }],
    ["github", "/user", 200, { login: "ada" }],
    ["github", "/user/emails", 200, { message: "?" }],
  ]

test("a provider that is down or answers oddly signs nobody in", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  for (const [provider, path, status, body] of oddAnswers) {
    const account = providers.addAccount(provider, ada)
    const browser = openBrowser(app)
    const back = await browser.visit(app, provider, account)
    providers.faults.answers = { [path]: { status, body } }
    const { status: answered, body: answer } = await browser.call(
      finish,
      "POST",
      back
    )
    providers.faults.answers = {}
    assert.equal(answered, 503, `${path} ${JSON.stringify(body)}`)
    assert.equal(answer.error.code, "PROVIDER_UNAVAILABLE")
    assert.match(answer.error.message, /^(Google|GitHub) didn't answer/)
    assert.equal((await browser.refused("/session")).code, "UNAUTHENTICATED")
  }
  // The operator learns why, and the log holds no code, token or address.
  const logged = JSON.stringify(app.logged("error"))
  assert.equal(app.logged("error").length, oddAnswers.length)
  assert.match(logged, /invalid_client/)
  assert.match(logged, /incorrect_client_credentials/)
  assert.match(logged, /Not Found/)
  assert.doesNotMatch(logged, /ada@example|standin|code_verifier/)

  const account = providers.addAccount("google", ada)
  const browser = openBrowser(app)
  const back = await browser.visit(app, "google", account)
  await providers.close()
  const error = await browser.refused(finish, "POST", back)
  assert.equal(error.code, "PROVIDER_UNAVAILABLE")
  assert.deepEqual(app.errors, [])
})

test("an ID token for another app or sign-in is refused", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const claims = {
    iss: "https://accounts.google.com",
    aud: providers.options("google").clientId,
    sub: "1",
    exp: Date.now() / 1000 + 3600,
    email: "ada@example.test",
    email_verified: true,
  }
  for (const wrong of [
    { nonce: "another" },
    { aud: "another-app" },
    { iss: "https://accounts.example.test" },
    { exp: Date.now() / 1000 - 1 },
  ]) {
    const browser = openBrowser(app)
    const { url } = await browser.must("/provider-sign-in", "POST", {
      provider: "google",
      returnTo,
    })
    const query = new URL(url).searchParams
    const payload = { ...claims, nonce: query.get("nonce"), ...wrong }
    const part = Buffer.from(JSON.stringify(payload)).toString("base64url")
    const answer = { status: 200, body: { id_token: `x.${part}.x` } }
    providers.faults.answers = { "/token": answer }
    const back = { state: query.get("state"), code: "any" }
    const error = await browser.refused(finish, "POST", back)
    assert.equal(error.code, "PROVIDER_UNAVAILABLE", JSON.stringify(wrong))
  }
  // Google has sent email_verified as text too.
  const browser = openBrowser(app)
  const { url } = await browser.must("/provider-sign-in", "POST", {
    provider: "google",
    returnTo,
  })
  const query = new URL(url).searchParams
  const payload = {
    ...claims,
    nonce: query.get("nonce"),
    email_verified: "true",
  }
  const part = Buffer.from(JSON.stringify(payload)).toString("base64url")
  providers.faults.answers = {
    "/token": { status: 200, body: { id_token: `x.${part}.x` } },
  }
  const back = { state: query.get("state"), code: "any" }
  const signedIn = await browser.must(finish, "POST", back)
  assert.equal(signedIn.user.email, "ada@example.test")
})

test("GitHub's word for an unchecked address reaches the person", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const browser = openBrowser(app)
  const account = providers.addAccount("github", ada)
  const back = await browser.visit(app, "github", account)
  providers.faults.answers = {
    "/login/oauth/access_token": {
      status: 200,
      body: { error: "unverified_user_email" },
    },
  }
  const error = await browser.refused(finish, "POST", back)
  assert.equal(error.code, "EMAIL_NOT_VERIFIED")
})

test("one address gets fifty failed sign-ins, and others go on", async (t) => {
  const app = await startWithProviders()
  t.after(() => app.close())
  const { providers } = app
  const account = providers.addAccount("google", ada)
  // Everyone in an office shares an address, so what works never counts.
  const office = "203.0.113.9"
  for (let count = 0; count < 5; count++) {
    await signInWith(app, openBrowser(app, office), "google", account)
  }
  for (let count = 0; count < 50; count++) {
    const browser = openBrowser(app, office)
    const { state } = await browser.visit(app, "google", account)
    const wrong = { state, code: "wrong" }
    const error = await browser.refused(finish, "POST", wrong)
    assert.equal(error.code, "SIGN_IN_EXPIRED")
  }
  const asked = providers.requests.length
  const browser = openBrowser(app, office)
  const back = await browser.visit(app, "google", account)
  const blocked = await browser.call(finish, "POST", back)
  assert.equal(blocked.status, 429)
  assert.equal(providers.requests.length, asked)
  await signInWith(app, openBrowser(app, "198.51.100.4"), "google", account)
})

test("a provider without a client ID and secret waits for them", async (t) => {
  t.after(() => variables.forEach((name) => delete process.env[name]))
  const app = await startApp(auth({ signInWith: [google(), github()] }))
  t.after(() => app.close())
  const browser = openBrowser(app)
  assert.deepEqual(await browser.must("/sign-in-providers"), [])
  const start = { provider: "google", returnTo }
  const error = await browser.refused("/provider-sign-in", "POST", start)
  assert.equal(error.code, "PROVIDER_NOT_FOUND")
  assert.equal(error.message, "Google isn't set up for sign-in yet.")
  const warnings = app.logged("warn").map(({ message }) => message)
  assert.ok(
    warnings.includes(
      "Nobody can sign in with Google yet. Set DEF9_AUTH_GOOGLE_CLIENT_ID and DEF9_AUTH_GOOGLE_CLIENT_SECRET."
    )
  )
  assert.ok(warnings.some((message) => message.includes("GitHub")))

  process.env.DEF9_AUTH_GOOGLE_CLIENT_ID = "from-env"
  assert.throws(() => google(), /Set DEF9_AUTH_GOOGLE_CLIENT_SECRET too/)
  process.env.DEF9_AUTH_GOOGLE_CLIENT_SECRET = "from-env"
  assert.equal(google().page?.ready, true)
  assert.throws(
    () => github({ clientSecret: "only this" }),
    /Set DEF9_AUTH_GITHUB_CLIENT_ID too/
  )
})

test("the config refuses providers that can't work", () => {
  const client = { clientId: "id", clientSecret: "secret" }
  assert.throws(
    () => auth({ signInWith: [google(client), google(client)] }),
    /List each provider once/
  )
  assert.throws(
    () => auth({ strategies: [bearer()], signInWith: [google(client)] }),
    /Add session\(\) to strategies/
  )
  // Anyone can sign in as anyone at a stand-in, so it stays on this machine.
  assert.throws(
    () => github({ ...client, url: "https://github.example.test" }),
    /has to be on this machine/
  )
  const installed = auth({
    signInWith: [google(client), github({ ...client, url: "http://[::1]:1" })],
  })
  assert.ok(defineConfig({ modules: [installed] }))
  // Nothing that prints the config shows a secret.
  assert.doesNotMatch(JSON.stringify(installed.options), /secret/)
})
