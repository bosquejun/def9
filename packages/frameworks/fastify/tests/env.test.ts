import assert from "node:assert/strict"
import { test } from "node:test"

import { defineConfig } from "@def9/core"
import { fastify } from "@def9/fastify"

test("DEF9_HOST and DEF9_PORT set the listen address unless the config does", async (t) => {
  t.after(() => {
    delete process.env.DEF9_HOST
    delete process.env.DEF9_PORT
  })
  process.env.DEF9_HOST = "127.0.0.1"
  process.env.DEF9_PORT = "0"
  const runtime = fastify().create()
  await runtime.mount([])
  try {
    const address = new URL(await runtime.start())
    assert.equal(address.hostname, "127.0.0.1")
    assert.notEqual(address.port, "39490")
  } finally {
    await runtime.close()
  }

  process.env.DEF9_PORT = "not-a-port"
  process.env.DEF9_SECURE_COOKIES = "sometimes"
  t.after(() => delete process.env.DEF9_SECURE_COOKIES)
  // The host falls back to its defaults; the config check reports both.
  assert.throws(
    () => defineConfig({ framework: fastify(), modules: [] }),
    (error) => {
      assert.ok(error instanceof Error && "issues" in error)
      assert.deepEqual(
        (error.issues as { path: PropertyKey[] }[]).map(({ path }) => path[1]),
        ["DEF9_SECURE_COOKIES", "DEF9_PORT"]
      )
      return true
    }
  )
})
