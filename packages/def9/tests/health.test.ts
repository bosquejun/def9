import assert from "node:assert/strict"
import { test } from "node:test"

import { defineConfig, defineLogger } from "@def9/core"
import type { FrameworkContext } from "@def9/core/adapters"
import { createApp } from "@def9/core/server"

type CheckHealth = NonNullable<FrameworkContext["checkHealth"]>

/** Starts an app and returns the check it gives its framework. */
async function start(ping?: () => void | Promise<void>) {
  let checkHealth: CheckHealth | undefined
  const app = createApp(
    defineConfig({
      modules: [],
      logger: defineLogger({ write() {} }),
      database: { open: () => ({ ping, close() {} }) },
      framework: {
        create(context) {
          checkHealth = context?.checkHealth
          return { mount() {}, start: () => "http://localhost", close() {} }
        },
      },
    })
  )
  await app.start()
  assert.ok(checkHealth)
  return { app, checkHealth }
}

test("an app is healthy while its database answers, and recovers with it", async () => {
  let down = false
  const { app, checkHealth } = await start(() => {
    if (down) throw new Error("connection refused")
  })
  await checkHealth()
  down = true
  await assert.rejects(checkHealth(), /connection refused/)
  down = false
  await checkHealth()
  await app.close()
})

test("an app is unhealthy from the moment it starts to stop", async () => {
  const { app, checkHealth } = await start()
  await checkHealth()
  const closing = app.close()
  await assert.rejects(checkHealth(), /shutting down/)
  await closing
})

test("checks that overlap reach the database once", async () => {
  let pings = 0
  const { app, checkHealth } = await start(async () => void pings++)
  await Promise.all([checkHealth(), checkHealth(), checkHealth()])
  assert.equal(pings, 1)
  await checkHealth()
  assert.equal(pings, 2)
  await app.close()
})
