import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import auth, { clerk, google, jwt, session } from "@def9/auth"
import { startClerk } from "@def9/test-support"

import { startApp } from "./support/app.ts"

/** Starts an app that takes tokens from a service that isn't Clerk. */
async function start(
  t: TestContext,
  options: Partial<Parameters<typeof jwt>[0]> = {}
) {
  const service = await startClerk()
  const app = await startApp(
    auth({
      signInWith: [
        jwt({
          id: "auth0",
          name: "Auth0",
          issuer: `${service.issuer}/`,
          audience: "https://api.example.test",
          jwksUrl: `${service.url}/.well-known/jwks.json`,
          ...options,
        }),
      ],
    })
  )
  t.after(async () => {
    await app.close()
    await service.close()
  })
  const claims = {
    iss: `${service.issuer}/`,
    aud: "https://api.example.test",
    email: "ada@example.test",
    email_verified: true,
    name: "Ada",
  }
  return {
    ...app,
    service,
    token: (own: object = {}, sub = "auth0|1") =>
      service.token(sub, { ...claims, ...own }),
    async read(token: string) {
      return app.call("/session", {
        headers: { authorization: `Bearer ${token}` },
      })
    },
  }
}

test("a service with standard claims signs people in", async (t) => {
  const { read, token, service } = await start(t)
  const { status, body } = await read(token())
  assert.equal(status, 200)
  assert.equal(body.data.user.email, "ada@example.test")
  assert.equal(body.data.user.name, "Ada")
  // A new address there changes nothing here.
  const again = await read(token({ email: "other@example.test" }))
  assert.equal(again.body.data.user.id, body.data.user.id)

  assert.equal((await read(token({ aud: "another-app" }))).status, 401)
  assert.equal((await read(token({ aud: undefined }))).status, 401)
  assert.equal((await read(token({ iss: service.issuer }))).status, 401)
  const unchecked = { email: "eve@example.test", email_verified: false }
  assert.equal((await read(token(unchecked, "auth0|2"))).status, 401)
})

test("readUser says who someone is when the token doesn't", async (t) => {
  const { read, token } = await start(t, {
    readUser: ({ sub }) =>
      sub === "auth0|1"
        ? { email: "from-api@example.test", emailVerified: true, name: null }
        : null,
  })
  const { body } = await read(token({ email: undefined }))
  assert.equal(body.data.user.email, "from-api@example.test")
  assert.equal((await read(token({}, "auth0|2"))).status, 401)
})

test("an app has one outside service, with an ID of its own", () => {
  const options = {
    name: "Other",
    issuer: "https://id.example.test",
    audience: "app",
  }
  assert.throws(
    () => auth({ signInWith: [clerk(), jwt({ ...options, id: "other" })] }),
    /only one of clerk\(\) and jwt\(\)/
  )
  assert.throws(
    () =>
      auth({
        signInWith: [google(), jwt({ ...options, id: "google" })],
      }),
    /an ID of its own/
  )
  assert.throws(
    () => jwt({ ...options, id: "other", issuer: "http://id.example.test" }),
    /https/
  )
})
