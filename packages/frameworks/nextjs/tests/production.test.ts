import assert from "node:assert/strict"
import { join } from "node:path"
import { after, before, test } from "node:test"

import { createNextApp } from "./support/next-app.ts"
import {
  admin,
  createAdmin,
  postJson,
  readPage,
  sessionOf,
  submitForm,
} from "./support/pages.ts"

const app = createNextApp()
after(() => app.remove())
let url: string
let output: () => string
let session: string
let built: string

before(async () => {
  app.migrate()
  const build = app.run(["build"])
  assert.equal(build.status, 0, build.output)
  built = build.output
  ;({ url, output } = await app.start("start"))
  session = await createAdmin(url)
})

test("a page with public data is built ahead of time, and one for its visitor isn't", async () => {
  assert.match(built, /○ \/\s/)
  assert.match(built, /◐ \/account\s/)
  assert.match(built, /◐ \/clock\s/)
  assert.match((await readPage(url)).text, /First release/)
})

test("the API, the health check and unknown addresses answer as on any host", async () => {
  const list = await fetch(`${url}/api/v1/changelogs`)
  assert.equal(list.status, 200)
  const { data } = (await list.json()) as { data: { title: string }[] }
  assert.deepEqual(
    data.map(({ title }) => title),
    ["First release"]
  )
  for (const [path, status] of [
    ["/api/health", 200],
    ["/api/nope", 404],
    ["/api/v1/changelogs/nope", 404],
  ] as const) {
    const response = await fetch(url + path)
    assert.equal(response.status, status, path)
    assert.match(response.headers.get("content-type") ?? "", /json/)
    assert.equal(response.headers.get("x-content-type-options"), "nosniff")
    assert.equal(
      response.headers.get("content-security-policy"),
      "default-src 'none'; frame-ancestors 'none'"
    )
  }
})

test("the API refuses writes from another site", async () => {
  const send = (origin: string) =>
    postJson(
      `${url}/api/v1/changelogs`,
      { title: "Second release" },
      { cookie: session, origin }
    )
  assert.equal((await send("https://evil.example")).status, 403)
  assert.equal((await send(url)).status, 201)
})

test("a page's calls run as its visitor, and once for the same question", async () => {
  const page = `${url}/account`
  assert.match(
    (await readPage(page)).text,
    /Signed out: UNAUTHENTICATED, read once/
  )
  assert.match(
    (await readPage(page, { cookie: session })).text,
    /Signed in as ada@example\.com, read once/
  )
  assert.match((await readPage(page)).text, /Signed out/)
})

test("a service may read the clock for an uncached page", async () => {
  const first = /Now one [^<]+/.exec((await readPage(`${url}/clock`)).text)
  const second = /Now one [^<]+/.exec((await readPage(`${url}/clock`)).text)
  assert.ok(first && second)
  assert.notEqual(first[0], second[0])
})

test("a Server Action signs in and out", async () => {
  const page = `${url}/account`
  const wrong = await submitForm(page, { ...admin, password: "not the one!" })
  assert.equal(wrong.status, 303)
  assert.match(
    wrong.headers.get("location") ?? "",
    /error=INVALID_CREDENTIALS$/
  )
  assert.equal(sessionOf(wrong), undefined)

  const signedIn = await submitForm(page, admin)
  const cookie = sessionOf(signedIn)
  assert.ok(cookie)
  const [header] = signedIn.headers.getSetCookie()
  for (const part of [/HttpOnly/i, /Secure/i, /SameSite=lax/i, /Path=\//i]) {
    assert.match(header, part)
  }
  // Next.js answers with the page, which already belongs to the new session.
  assert.match(await signedIn.text(), /Signed in as/)

  const signedOut = await submitForm(page, {}, { cookie })
  assert.match(await signedOut.text(), /Signed out/)
  assert.match((await readPage(page, { cookie })).text, /Signed out/)
})

test("a page can't change data while it renders, or read its visitor in a cached function", async () => {
  const { text } = await readPage(`${url}/mistakes`)
  assert.match(
    text,
    /changelog\.addEntry changes data, so a page can.{1,8}t call it/
  )
  assert.match(text, /changelog\.countReads runs as the visitor.*asPublic/)
  const list = await fetch(`${url}/api/v1/changelogs`)
  assert.doesNotMatch(await list.text(), /While rendering/)
})

test("guessing passwords through the form is limited", async () => {
  let refused: string | undefined
  for (let attempt = 0; attempt < 40 && !refused; attempt++) {
    const answer = await submitForm(`${url}/account`, {
      email: "grace@example.com",
      password: "not the password",
    })
    const location = answer.headers.get("location") ?? ""
    if (location.endsWith("RATE_LIMITED")) refused = location
  }
  assert.ok(refused)
  assert.match(output(), /DEF9_TRUST_PROXY/)
})

test("an app that can't start answers 503, and starts once it can", async () => {
  const more = { DEF9_SQLITE_PATH: join(app.root, "later.sqlite") }
  const late = await app.start("start", more)
  for (const path of ["/api/health", "/api/v1/changelogs"]) {
    const response = await fetch(late.url + path)
    assert.equal(response.status, 503, path)
    const { error } = (await response.json()) as { error: { code: string } }
    assert.equal(error.code, "UNAVAILABLE")
  }
  assert.match(late.output(), /the app couldn't start/)
  // What was built stays up without the database.
  assert.match((await readPage(late.url)).text, /First release/)
  app.migrate(more)
  assert.equal((await fetch(`${late.url}/api/health`)).status, 200)
})
