import assert from "node:assert/strict"
import { test } from "node:test"
import { setImmediate } from "node:timers/promises"

import { defineConfig, defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import { fastify } from "@def9/fastify"

// Node reports each deprecation once per process, so this needs its own file.
test("an app starts, answers and stops without Node warnings", async (t) => {
  const warnings: string[] = []
  const collect = (warning: Error) => void warnings.push(String(warning))
  process.on("warning", collect)
  t.after(() => process.off("warning", collect))

  const messages: string[] = []
  const app = createApp(
    defineConfig({
      framework: fastify({ port: 0, scalar: true }),
      logger: defineLogger({
        write: ({ message }) => void messages.push(message),
      }),
      modules: [],
    })
  )
  t.after(() => app.close())
  const address = await app.start()
  assert.equal((await fetch(`${address}/missing`)).status, 404)
  await app.close()
  await setImmediate()

  assert.deepEqual(warnings, [])
  // Def9 logs requests itself, so Fastify's own request lines stay off.
  assert.ok(messages.some((message) => message.startsWith("Server listening")))
  assert.ok(
    !messages.some((message) =>
      /incoming request|request completed|Route GET/.test(message)
    ),
    messages.join("\n")
  )
})
