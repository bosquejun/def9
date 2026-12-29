import assert from "node:assert/strict"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig, defineLogger } from "@def9/core"
import { buildAdmin, createApp } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { testDatabase } from "@def9/test-support"

async function folder(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "def9-admin-off-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test("an admin that is turned off builds no browser files", async (t) => {
  const root = await folder(t)
  const config = defineConfig({ modules: [auth(), admin({ enabled: false })] })
  assert.equal(await buildAdmin(config, root), undefined)
  assert.deepEqual(await readdir(root), [])
})

test("an admin that is turned off isn't served, but its API is", async (t) => {
  const directory = await folder(t)
  const messages: string[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({
        write: ({ message }) => void messages.push(message),
      }),
      framework: fastify({ port: 0 }),
      database: testDatabase({ directory }),
      modules: [auth(), admin({ enabled: false })],
    })
  )
  // def9 develop always sets this, and the app must not redirect there.
  process.env.DEF9_ADMIN_DEV_URL = "http://localhost:39491"
  t.after(async () => {
    delete process.env.DEF9_ADMIN_DEV_URL
    await app.close()
  })
  const address = await app.start()
  const status = async (path: string) =>
    (await fetch(`${address}${path}`, { redirect: "manual" })).status

  assert.equal(await status("/admin"), 404)
  assert.equal(await status("/api/v1/admin/access"), 401)
  const log = messages.join("\n")
  assert.match(log, /Setup token: /)
  assert.doesNotMatch(log, /\/admin\/auth\/setup|admin isn't built/)
})
