import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig, defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import { testDatabase } from "@def9/test-support"

const configured = "a setup token of at least 32 characters"
const developToken = "a token for one run of def9 develop"

type Settings = {
  url?: string
  path?: `/${string}`
  setupToken?: string
  env?: Record<string, string>
  directory?: string
}

/** Starts an app without a system admin, and returns what it says about setup. */
async function firstStart(t: TestContext, settings: Settings = {}) {
  const { url, path, setupToken, env = {} } = settings
  const directory =
    settings.directory ?? (await mkdtemp(join(tmpdir(), "def9-setup-link-")))
  const sent: unknown[] = []
  const { send } = process
  const messages: string[] = []
  Object.assign(process.env, env)
  process.send = (message: unknown) => sent.push(message) > 0
  const app = createApp(
    defineConfig({
      url,
      logger: defineLogger({
        write: ({ message }) => void messages.push(message),
      }),
      database: testDatabase({ directory }),
      modules: [auth({ setupToken }), admin({ path })],
    })
  )
  t.after(async () => {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  })
  try {
    await app.start()
  } finally {
    process.send = send
    for (const name of Object.keys(env)) delete process.env[name]
  }
  const message = messages.find((text) => text.includes("system admin"))
  assert.ok(message)
  return { message, sent, directory }
}

test("the log has a setup link with the token after the #", async (t) => {
  const { message, sent } = await firstStart(t, {
    url: "https://app.example.test/",
    path: "/ops",
  })
  assert.match(
    message,
    /Open this link: https:\/\/app\.example\.test\/ops\/auth\/setup#token=[\w-]{32,}$/
  )
  assert.deepEqual(sent, [])
})

test("the link's address comes from DEF9_APP_URL, or is left out", async (t) => {
  const env = { DEF9_APP_URL: "https://env.example.test" }
  const known = await firstStart(t, { env })
  assert.match(
    known.message,
    /: https:\/\/env\.example\.test\/admin\/auth\/setup#/
  )
  const unknown = await firstStart(t)
  assert.match(
    unknown.message,
    /Add this to your app's address: \/admin\/auth\/setup#token=\S+$/
  )
})

test("a configured token is left out of the link", async (t) => {
  const { message } = await firstStart(t, { setupToken: configured })
  assert.match(message, /configured setup token/)
  assert.match(message, /: \/admin\/auth\/setup$/)
  assert.ok(!message.includes(configured))
})

test("def9 develop is asked to open a link that survives a restart", async (t) => {
  const env = {
    DEF9_ADMIN_DEV_URL: "http://localhost:39491",
    DEF9_ADMIN_DEV_TOKEN: developToken,
  }
  const directory = await mkdtemp(join(tmpdir(), "def9-setup-link-"))
  const link = `http://localhost:39491/admin/auth/setup#token=${developToken}`
  for (let start = 0; start < 2; start++) {
    const { message, sent } = await firstStart(t, {
      env,
      directory,
      url: "https://app.example.test",
    })
    assert.ok(message.endsWith(`Open this link: ${link}`))
    assert.deepEqual(sent, [{ type: "def9:open", url: link }])
  }
})

test("a leftover develop token is ignored outside def9 develop", async (t) => {
  const env = { DEF9_ADMIN_DEV_TOKEN: developToken }
  const { message, sent } = await firstStart(t, { env })
  assert.ok(!message.includes(developToken))
  assert.deepEqual(sent, [])
})
