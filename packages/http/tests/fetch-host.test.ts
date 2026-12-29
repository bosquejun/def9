import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineContract,
  defineLogger,
  defineModule,
  mutation,
  webhook,
} from "@def9/core"
import {
  createLogger,
  createModuleRunner,
  defineHandlers,
} from "@def9/core/server"
import { createFetchHost } from "@def9/http"
import { z } from "zod"

import { fetchFramework } from "./support/fetch-provider.ts"
import { testHostProtection } from "./support/host-protection.ts"

testHostProtection("fetch host", {
  local: () => fetchFramework(),
  proxied: () => fetchFramework({ proxied: true }),
})

const logger = createLogger(defineLogger({ write() {} }))
const orders = defineModule({
  id: "orders",
  contract: defineContract({
    operations: {
      shopEvents: webhook({
        path: "/webhooks/shop",
        description: "Receives events from the shop.",
        headers: ["shop-signature"],
      }),
      note: mutation({
        auth: "public",
        input: z.object({ text: z.string() }),
        output: z.object({ text: z.string() }),
      }),
      ping: mutation({
        auth: "public",
        input: z.object({}),
        output: z.object({}),
      }),
    },
  }),
})

function createHost() {
  const received: unknown[] = []
  const runner = createModuleRunner(
    orders,
    defineHandlers(orders, {
      shopEvents({ input }) {
        received.push(input)
        return { success: true }
      },
      note: ({ input }) => input,
      ping: () => ({}),
    })
  )
  const host = createFetchHost([runner], { logger })
  async function send(path: string, init: RequestInit = {}) {
    const response = await host(
      new Request(`http://internal.invalid/api/v1/orders${path}`, {
        method: "POST",
        ...init,
      }),
      { host: "app.example.com", secure: true }
    )
    const { data, error } = (await response.json()) as {
      data: unknown
      error: { code: string } | null
    }
    return { status: response.status, data, code: error?.code }
  }
  return { received, send }
}

const json = { "content-type": "application/json" }

test("a webhook gets the exact text the sender signed", async () => {
  const { received, send } = createHost()
  const bodies = ['{ "a": 1.0 }', "\uFEFF{}", "a=1&b=2", "", "Grüße 👋"]
  for (const body of bodies) {
    const { status } = await send("/webhooks/shop", {
      body,
      headers: { "shop-signature": "sig", cookie: "secret" },
    })
    assert.equal(status, 200)
  }
  assert.deepEqual(
    received,
    bodies.map((body) => ({ body, headers: { "shop-signature": "sig" } }))
  )
})

test("operations accept only JSON", async () => {
  const { send } = createHost()
  const body = JSON.stringify({ text: "hello" })
  assert.deepEqual(await send("/note", { body, headers: json }), {
    status: 200,
    data: { text: "hello" },
    code: undefined,
  })
  for (const type of ["text/plain", "application/jsonp", "text/html"]) {
    const refused = await send("/note", {
      body,
      headers: { "content-type": type },
    })
    assert.equal(refused.status, 415, type)
    assert.equal(refused.code, "UNSUPPORTED_MEDIA_TYPE")
  }
  for (const broken of ["{", ""]) {
    const refused = await send("/note", { body: broken, headers: json })
    assert.equal(refused.status, 400)
    assert.equal(refused.code, "INVALID_JSON")
  }
  assert.equal((await send("/ping")).status, 200)
})

test("a body over 1 MiB is refused, with or without a declared length", async () => {
  const { send } = createHost()
  const large = JSON.stringify({ text: "a".repeat(1024 * 1024) })
  const chunks = new Response(large).body
  const bodies: RequestInit[] = [
    { body: large, headers: { ...json, "content-length": `${large.length}` } },
    { body: chunks, duplex: "half", headers: json } as RequestInit,
  ]
  for (const init of bodies) {
    const refused = await send("/note", init)
    assert.equal(refused.status, 413)
    assert.equal(refused.code, "PAYLOAD_TOO_LARGE")
  }
})

test("two modules can't serve the same prefix", () => {
  const create = (id: string) => {
    const module = defineModule({
      id,
      contract: defineContract({
        api: { baseSegment: "shared" },
        operations: {
          ping: mutation({
            auth: "public",
            input: z.object({}),
            output: z.object({}),
          }),
        },
      }),
    })
    return createModuleRunner(
      module,
      defineHandlers(module, { ping: () => ({}) })
    )
  }
  assert.throws(
    () => createFetchHost([create("one"), create("two")], { logger }),
    /Modules one and two both serve \/api\/v1\/shared/
  )
})
