import assert from "node:assert/strict"
import { test } from "node:test"

import { viteSite } from "@def9/vite"

test("a site is at / and in ./web unless told otherwise", () => {
  const { path, root } = viteSite()
  assert.deepEqual({ path, root }, { path: "/", root: "./web" })
  assert.equal(viteSite({ path: "/shop/eu" }).path, "/shop/eu")
})

test("a site can't take the API's address", () => {
  for (const path of ["/api", "/api/shop", "shop", "/shop/", "/:id"])
    assert.throws(() => viteSite({ path }), path)
  assert.equal(viteSite({ path: "/apiary" }).path, "/apiary")
})

test("allowed origins can't add rules to the policy", () => {
  viteSite({
    allow: {
      scripts: ["https://cdn.example.com", "https://*.example.com:8443"],
      connections: ["wss://live.example.com"],
    },
  })
  for (const origin of [
    "https://a.example.com; script-src *",
    "https://a.example.com 'unsafe-inline'",
    "'unsafe-eval'",
    "http://a.example.com",
    "https://a.example.com/path",
    "https:",
    "*",
    "https://*",
  ])
    assert.throws(() => viteSite({ allow: { scripts: [origin] } }), origin)
})
