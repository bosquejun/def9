import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { once } from "node:events"
import { request, type IncomingMessage } from "node:http"
import { connect } from "node:net"
import { text } from "node:stream/consumers"
import { test, type TestContext } from "node:test"

import {
  defineContract,
  defineModule,
  error,
  mutation,
  webhook,
} from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { z } from "zod"

const orders = defineModule({
  id: "orders",
  contract: defineContract({
    errors: {
      NOT_FROM_SHOP: error({ kind: "bad_request", message: "Unknown sender" }),
    },
    operations: {
      shopEvents: webhook({
        path: "/webhooks/shop",
        description: "Receives events from the shop.",
        headers: ["shop-signature", "shop-event"],
        errors: ["NOT_FROM_SHOP"],
      }),
      note: mutation({
        auth: "public",
        input: z.object({ text: z.string() }),
        output: z.object({ text: z.string() }),
      }),
    },
  }),
})
const sign = (body: string | Buffer) =>
  createHmac("sha256", "shop secret").update(body).digest("hex")

function createRunner() {
  const received: { body: string; event?: string }[] = []
  const runner = createModuleRunner(
    orders,
    defineHandlers(orders, {
      shopEvents({ input: { body, headers }, error }) {
        if (headers["shop-signature"] !== sign(body)) {
          throw error("NOT_FROM_SHOP")
        }
        received.push({ body, event: headers["shop-event"] })
        // @ts-expect-error Only the headers the contract names arrive.
        assert.equal(headers["cookie"], undefined)
        return { success: true }
      },
      note: ({ input }) => input,
    })
  )
  return { runner, received }
}

async function start(t: TestContext) {
  const { runner, received } = createRunner()
  const host = fastify({ port: 0 }).create()
  t.after(() => host.close())
  await host.mount([runner])
  const address = await host.start()
  async function send(
    body: string | Buffer | undefined,
    headers: Record<string, string> = {},
    path = "/webhooks/shop"
  ) {
    const response = await fetch(`${address}/api/v1/orders${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: body as string | undefined,
    })
    const { error } = JSON.parse(await response.text())
    return { status: response.status, code: error?.code }
  }
  return { address: address!, received, send }
}

test("a webhook gets the exact text the sender signed", async (t) => {
  const { received, send } = await start(t)
  const bodies = [
    // Parsing and writing any of these again would change them.
    '{ "a":1.0,  "b":"\\u00e9 é 🙂", "a":2 }\n',
    '{"__proto__":{"x":1}}',
    "not json",
    "[".repeat(5000),
    "",
  ]
  for (const body of bodies) {
    const headers = { "shop-signature": sign(body), "shop-event": "sold" }
    assert.deepEqual(await send(body, headers), {
      status: 200,
      code: undefined,
    })
  }
  assert.deepEqual(
    received,
    bodies.map((body) => ({ body, event: "sold" }))
  )
  // The sender decides what it calls its body.
  const body = '{"a":1}'
  for (const type of [
    "text/plain",
    "application/x-shop+json",
    "application/x-www-form-urlencoded",
  ]) {
    const { status } = await send(body, {
      "shop-signature": sign(body),
      "content-type": type,
    })
    assert.equal(status, 200, type)
  }
})

test("a changed, unsigned or oversized body is refused", async (t) => {
  const { address, received, send } = await start(t)
  const signature = { "shop-signature": sign('{"paid":1}') }
  const notText = Buffer.from([0x7b, 0xff, 0x7d])
  for (const [body, headers] of [
    ['{"paid":100}', signature],
    ['{"paid":1} ', signature],
    ['{"paid":1}', {}],
    [undefined, signature],
    // A handler checks the text it reads, so bytes that aren't text never pass.
    [notText, { "shop-signature": sign(notText) }],
  ] as const) {
    assert.deepEqual(await send(body, headers), {
      status: 400,
      code: "NOT_FROM_SHOP",
    })
  }
  // The server refuses a declared length without reading the body, so sending
  // one would race with the server closing the connection.
  const huge = request(`${address}/api/v1/orders/webhooks/shop`, {
    method: "POST",
    headers: { ...signature, "content-length": String(1024 * 1024 + 1) },
  }).end()
  const [response] = (await once(huge, "response")) as [IncomingMessage]
  assert.equal(response.statusCode, 413)
  const { error } = JSON.parse(await text(response))
  assert.equal(error.code, "PAYLOAD_TOO_LARGE")
  assert.deepEqual(received, [])
})

test("other operations of the module still take only JSON", async (t) => {
  const { send, address } = await start(t)
  assert.equal((await send('{"text":"a"}', {}, "/note")).status, 200)
  assert.deepEqual(await send("not json", {}, "/note"), {
    status: 400,
    code: "INVALID_JSON",
  })
  assert.deepEqual(
    await send('{"text":"a"}', { "content-type": "text/plain" }, "/note"),
    { status: 415, code: "UNSUPPORTED_MEDIA_TYPE" }
  )
  assert.equal((await send("{}", {}, "/webhooks/other")).status, 404)
  const wrongMethod = await fetch(`${address}/api/v1/orders/webhooks/shop`)
  assert.equal(wrongMethod.status, 405)
  assert.equal(wrongMethod.headers.get("allow"), "POST")
})

test("a sender without a content type is heard too", async (t) => {
  const { address, received } = await start(t)
  const { hostname, port } = new URL(address)
  const body = '{"a":1}'
  const answer = await new Promise<string>((resolve, reject) => {
    const socket = connect(Number(port), hostname, () =>
      socket.end(
        [
          "POST /api/v1/orders/webhooks/shop HTTP/1.1",
          `Host: ${hostname}:${port}`,
          `Shop-Signature: ${sign(body)}`,
          `Content-Length: ${body.length}`,
          "Connection: close",
          "",
          body,
        ].join("\r\n")
      )
    )
    let text = ""
    socket.on("data", (chunk) => (text += chunk))
    socket.on("end", () => resolve(text))
    socket.on("error", reject)
  })
  assert.match(answer, /^HTTP\/1\.1 200 /)
  assert.deepEqual(received, [{ body, event: undefined }])
})

test("a webhook works in process and with standard requests", async () => {
  const { runner, received } = createRunner()
  const body = '{"a":1}'
  const headers = { "shop-signature": sign(body) }
  assert.equal(
    (await runner.invoke("shopEvents", { body, headers })).kind,
    "success"
  )
  const response = await createRestAdapter(runner).handle(
    new Request("https://app.test/api/v1/orders/webhooks/shop", {
      method: "POST",
      headers,
      body,
    })
  )
  assert.equal(response.status, 200)
  assert.equal(received.length, 2)
})

test("OpenAPI describes a webhook's headers and leaves its body open", () => {
  const { runner } = createRunner()
  const { paths } = createOpenApiDocument([createRestAdapter(runner)])
  const { parameters, requestBody, responses } = paths[
    "/api/v1/orders/webhooks/shop"
  ].post as {
    parameters: { name: string; in: string }[]
    requestBody: { content: object }
    responses: Record<string, { description: string }>
  }
  assert.deepEqual(
    parameters.map(({ name, in: place }) => [name, place]),
    [
      ["shop-signature", "header"],
      ["shop-event", "header"],
    ]
  )
  assert.deepEqual(requestBody.content, { "application/json": { schema: {} } })
  assert.match(responses[400].description, /NOT_FROM_SHOP/)
  assert.doesNotMatch(responses[400].description, /INVALID_JSON/)
})

test("checks a webhook's definition", () => {
  // @ts-expect-error A webhook without a header can't tell who sent it.
  assert.throws(() => webhook({ headers: [] }))
  assert.throws(
    () => webhook({ headers: ["Shop-Signature"] }),
    /Expected header names in lowercase/
  )
  // Its input is always the body and headers.
  assert.throws(() => webhook({ headers: ["a"], input: z.object({}) }))
  const limitOf = (definition: object) => Reflect.get(definition, "rateLimit")
  assert.equal(limitOf(webhook({ headers: ["a"] })), false)
  const rateLimit = { max: 5, window: "1m" } as const
  assert.deepEqual(limitOf(webhook({ headers: ["a"], rateLimit })), rateLimit)
})
