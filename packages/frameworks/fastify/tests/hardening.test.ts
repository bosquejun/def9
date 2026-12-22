import assert from "node:assert/strict"
import { request } from "node:http"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  mutation,
  query,
} from "@def9/core"
import { createApp, defineHandlers } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { errorEnvelopeSchema } from "@def9/http"
import { z } from "zod"

const io = {
  auth: "public",
  input: z.object({}),
  output: z.object({ ok: z.boolean() }),
} as const
const notes = defineModule({
  id: "notes",
  contract: defineContract({
    operations: {
      read: query({ ...io, path: "/" }),
      save: mutation({ ...io, path: "/save" }),
    },
  }),
})
const handler = () => ({ ok: true })

async function start(
  t: TestContext,
  options: Parameters<typeof fastify>[0] = {},
  security?: { allowedOrigins: string[] }
) {
  const app = createApp(
    defineConfig({
      framework: fastify({ port: 0, ...options }),
      logger: defineLogger({ write() {} }),
      security,
      modules: [notes],
    }),
    defineHandlers(notes, { read: handler, save: handler })
  )
  t.after(() => app.close())
  const address = new URL((await app.start()) ?? "")

  /** Node's fetch won't send a chosen Host or an unescaped path. */
  return (
    path: string,
    {
      method = "GET",
      headers = {},
      body,
    }: {
      method?: string
      headers?: Record<string, string>
      body?: string
    } = {}
  ) =>
    new Promise<{
      status?: number
      headers: Record<string, string | string[] | undefined>
      text: string
    }>((resolve, reject) => {
      const sent = request(
        { host: address.hostname, port: address.port, path, method, headers },
        async (response) => {
          let text = ""
          for await (const chunk of response) text += chunk
          resolve({
            status: response.statusCode,
            headers: response.headers,
            text,
          })
        }
      )
      sent.on("error", reject)
      sent.end(body)
    })
}

test("every host error uses the Def9 envelope", async (t) => {
  const send = await start(t)
  const json = { "content-type": "application/json" }
  // The server refuses a declared length without reading the body, so sending
  // one would race with the server closing the connection.
  const large = { ...json, "content-length": "2000000" }
  for (const [path, options, status, code] of [
    ["/nope", {}, 404, "NOT_FOUND"],
    ["/api/v1/nope", { method: "POST" }, 404, "NOT_FOUND"],
    ["/api/v1/notes/%E0%A4%A", {}, 400, "INVALID_URL"],
    [
      "/api/v1/notes/save",
      { method: "POST", headers: large },
      413,
      "PAYLOAD_TOO_LARGE",
    ],
    [
      "/api/v1/notes/save",
      { method: "POST", headers: json, body: "{" },
      400,
      "INVALID_JSON",
    ],
  ] as const) {
    const response = await send(path, options)
    assert.equal(response.status, status, path)
    const { error } = errorEnvelopeSchema.parse(JSON.parse(response.text))
    assert.equal(error.code, code)
    assert.equal(response.headers["x-request-id"], error.requestId)
    assert.equal(response.headers["x-content-type-options"], "nosniff", path)
  }
})

test("a local server only answers to local names", async (t) => {
  const send = await start(t)
  const status = async (host: string) =>
    (await send("/api/v1/notes", { headers: { host } })).status
  for (const host of ["localhost:1", "app.localhost", "127.0.0.1", "[::1]:80"])
    assert.equal(await status(host), 200, host)
  for (const host of [
    "evil.example",
    "localhost.evil.example",
    "127.0.0.1.nip.io",
  ])
    assert.equal(await status(host), 403, host)

  const refused = await send("/api/docs", { headers: { host: "evil.example" } })
  const { error } = errorEnvelopeSchema.parse(JSON.parse(refused.text))
  assert.equal(error.code, "HOST_NOT_ALLOWED")
})

test("a proxy or an allowed origin opens a local server to its name", async (t) => {
  const headers = { host: "api.example.com" }
  const proxied = await start(t, { trustProxy: "127.0.0.1" })
  assert.equal((await proxied("/api/v1/notes", { headers })).status, 200)
  const allowed = await start(
    t,
    {},
    { allowedOrigins: ["https://api.example.com"] }
  )
  assert.equal((await allowed("/api/v1/notes", { headers })).status, 200)
})

test("cross-origin writes are refused, except from security.allowedOrigins", async (t) => {
  const write = {
    method: "POST",
    headers: { origin: "https://app.example.com" },
  }
  const closed = await start(t)
  assert.equal((await closed("/api/v1/notes/save", write)).status, 403)
  const open = await start(
    t,
    {},
    { allowedOrigins: ["https://app.example.com"] }
  )
  assert.equal((await open("/api/v1/notes/save", write)).status, 200)
})

test("responses carry security headers, and the API reference still renders", async (t) => {
  const send = await start(t, { scalar: true, trustProxy: "127.0.0.1" })
  const plain = await send("/api/v1/notes")
  assert.equal(plain.headers["x-content-type-options"], "nosniff")
  assert.equal(plain.headers["x-frame-options"], "DENY")
  assert.equal(plain.headers["referrer-policy"], "no-referrer")
  assert.equal(plain.headers["cross-origin-resource-policy"], "same-origin")
  assert.equal(
    plain.headers["content-security-policy"],
    "default-src 'none'; frame-ancestors 'none'"
  )
  assert.equal(plain.headers["strict-transport-security"], undefined)

  const secure = await send("/api/v1/notes", {
    headers: { "x-forwarded-proto": "https" },
  })
  assert.equal(secure.headers["strict-transport-security"], "max-age=31536000")

  const docs = await send("/api/docs/")
  assert.equal(docs.status, 200)
  // A stricter policy would block the reference's own script.
  assert.equal(
    docs.headers["content-security-policy"],
    "frame-ancestors 'none'"
  )
})
