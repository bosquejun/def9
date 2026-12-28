import assert from "node:assert/strict"
import { test } from "node:test"
import Fastify from "fastify"
import { mountPublicFiles } from "../dist/public-files.js"

test("only exact module page paths serve HTML with a restrictive policy", async (t) => {
  const app = Fastify()
  t.after(() => app.close())
  mountPublicFiles(app, [
    {
      path: "/billing/return",
      type: "text/html",
      body: Buffer.from("<title>Billing</title>"),
    },
  ])
  const page = await app.inject("/billing/return?billing=subscribed")
  assert.equal(page.statusCode, 200)
  assert.equal(page.body, "<title>Billing</title>")
  assert.match(
    String(page.headers["content-security-policy"]),
    /script-src 'self'/
  )
  assert.equal(page.headers["referrer-policy"], "no-referrer")
  assert.equal(page.headers["cache-control"], "no-store")
  assert.equal((await app.inject("/billing/missing")).statusCode, 404)
  assert.equal(
    (await app.inject({ method: "POST", url: "/billing/return" })).statusCode,
    404
  )
})
