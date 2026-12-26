import assert from "node:assert/strict"
import { test } from "node:test"

import { fastify, protectFastify } from "@def9/fastify"
import Fastify from "fastify"

import { testHostProtection } from "../../../http/tests/support/host-protection.ts"

testHostProtection("fastify", {
  local: () => fastify({ port: 0 }),
  proxied: () => fastify({ port: 0, trustProxy: "127.0.0.1" }),
})

test("protectFastify covers only its scope of someone's own server", async (t) => {
  const app = Fastify()
  t.after(() => app.close())
  app.get("/page", async () => "page")
  app.register(async (scope) => {
    protectFastify(scope)
    scope.get("/api", async () => "api")
  })
  const page = await app.inject("/page")
  assert.equal(page.headers["content-security-policy"], undefined)
  const api = await app.inject({
    url: "/api",
    headers: { host: "app.example.com" },
  })
  assert.equal(api.statusCode, 200)
  assert.equal(api.headers["x-frame-options"], "DENY")
})
