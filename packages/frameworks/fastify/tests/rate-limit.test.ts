import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import { defineContract, defineModule, query } from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { z } from "zod"

const door = defineModule({
  id: "door",
  contract: defineContract({
    operations: {
      knock: query({
        auth: "public",
        rateLimit: { max: 1, window: "1m", by: "ip" },
        input: z.object({}),
        output: z.object({ ok: z.boolean() }),
      }),
    },
  }),
})
const createDoor = () =>
  createModuleRunner(
    door,
    defineHandlers(door, { knock: () => ({ ok: true }) })
  )

async function knocker(
  t: TestContext,
  options: Parameters<typeof fastify>[0] = {}
) {
  const host = fastify({ port: 0, ...options }).create()
  t.after(() => host.close())
  await host.mount([createDoor()])
  const address = await host.start()
  return (forwardedFor: string) =>
    fetch(`${address}/api/v1/doors/knock`, {
      headers: { "x-forwarded-for": forwardedFor },
    })
}

test("Fastify answers 429 with Retry-After, and ignores a forged address", async (t) => {
  const knock = await knocker(t)
  assert.equal((await knock("192.0.2.1")).status, 200)
  const refused = await knock("192.0.2.2")
  assert.equal(refused.status, 429)
  const seconds = Number(refused.headers.get("retry-after"))
  assert.ok(seconds > 0 && seconds <= 60)
  const body = JSON.parse(await refused.text())
  assert.equal(body.error.code, "RATE_LIMITED")
})

test("trustProxy limits by the address the proxy saw", async (t) => {
  t.after(() => {
    delete process.env.DEF9_TRUST_PROXY
  })
  process.env.DEF9_TRUST_PROXY = "127.0.0.1, 10.0.0.0/8"
  for (const knock of [
    await knocker(t),
    await knocker(t, { trustProxy: ["loopback"] }),
  ]) {
    assert.equal((await knock("192.0.2.1")).status, 200)
    assert.equal((await knock("192.0.2.2")).status, 200)
    // The caller can add addresses, but only the last came from the proxy.
    assert.equal((await knock("203.0.113.9, 192.0.2.1")).status, 429)
  }
})

test("OpenAPI documents the limit", () => {
  const { paths } = createOpenApiDocument([createRestAdapter(createDoor())])
  const responses = Reflect.get(paths["/api/v1/doors/knock"].get, "responses")
  assert.match(responses[429].description, /RATE_LIMITED/)
  assert.ok(responses[429].headers["retry-after"])
})
