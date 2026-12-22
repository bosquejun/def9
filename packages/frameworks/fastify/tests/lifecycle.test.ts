import assert from "node:assert/strict"
import { once } from "node:events"
import { connect } from "node:net"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  query,
} from "@def9/core"
import { createApp, defineHandlers } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { errorEnvelopeSchema } from "@def9/http"
import Fastify from "fastify"
import { z } from "zod"

import { requestTimeoutOptions } from "../dist/connections.js"
import { sendClientError } from "../dist/errors.js"

const jobs = defineModule({
  id: "job",
  contract: defineContract({
    operations: {
      run: query({
        path: "/",
        auth: "public",
        input: z.object({}),
        output: z.object({ done: z.boolean() }),
      }),
    },
  }),
})

type Ping = () => void | Promise<void>

/** Starts an app whose one operation waits until `finish()`. */
async function start(
  t: TestContext,
  {
    shutdownTimeoutSeconds = 5,
    ping,
  }: { shutdownTimeoutSeconds?: number; ping?: Ping } = {}
) {
  const logs: { level: string; message: string; fields: object }[] = []
  let finish = () => {}
  let started = () => {}
  const running = new Promise<void>((resolve) => (started = resolve))
  const finished = new Promise<void>((resolve) => (finish = resolve))
  const app = createApp(
    defineConfig({
      framework: fastify({ port: 0, shutdownTimeoutSeconds }),
      database: { open: () => ({ ping, close() {} }) },
      logger: defineLogger({
        write: ({ level, message, fields }) =>
          void logs.push({ level, message, fields }),
      }),
      modules: [jobs],
    }),
    defineHandlers(jobs, {
      async run() {
        started()
        await finished
        return { done: true }
      },
    })
  )
  t.after(() => {
    finish()
    return app.close()
  })
  const address = (await app.start()) ?? ""
  const port = Number(new URL(address).port)

  /** Opens a connection, sends text, and resolves with everything it got once closed. */
  function send(text: string) {
    const socket = connect(port, "127.0.0.1", () => socket.write(text))
    const closed = new Promise<string>((resolve) => {
      let received = ""
      socket.setEncoding("utf8")
      socket.on("data", (chunk) => (received += chunk))
      socket.on("error", () => {})
      socket.on("close", () => resolve(received))
    })
    t.after(() => socket.destroy())
    return { socket, closed }
  }
  return { app, address, send, logs, running, finish }
}

const get = (path: string) => `GET ${path} HTTP/1.1\r\nHost: localhost\r\n\r\n`

test("stopping the app lets a request finish and then ends its connection", async (t) => {
  const { app, send, running, finish, logs } = await start(t)
  const request = send(get("/api/v1/jobs"))
  // Browsers open connections ahead of use. Nothing is in progress on one.
  const unused = send("")
  await once(unused.socket, "connect")
  await running
  const startedAt = performance.now()
  const closing = app.close()
  finish()
  const response = await request.closed
  assert.match(response, /^HTTP\/1\.1 200 /)
  assert.match(response, /connection: close/i)
  assert.match(response, /"done":true/)
  await closing
  assert.ok(performance.now() - startedAt < 2000, "waited for nothing")
  assert.ok(!logs.some(({ level }) => level === "warn" || level === "error"))
})

test("requests that never finish can't hold up a stop", async (t) => {
  const { app, send, running, logs } = await start(t, {
    shutdownTimeoutSeconds: 1,
  })
  const stuck = send(get("/api/v1/jobs"))
  const halfSent = send(
    "POST /api/v1/jobs HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{"
  )
  await running
  const startedAt = performance.now()
  await app.close()
  const seconds = (performance.now() - startedAt) / 1000
  assert.ok(seconds > 0.9 && seconds < 3, `took ${seconds} seconds`)
  await Promise.all([stuck.closed, halfSent.closed])
  assert.ok(logs.some(({ message }) => message.includes("were cut")))
})

test("the health check says only whether the app can serve requests", async (t) => {
  let failure: Error | undefined
  const { address, logs } = await start(t, {
    ping() {
      if (failure) throw failure
    },
  })
  const url = `${address}/api/health`
  const healthy = await fetch(url)
  assert.equal(healthy.status, 200)
  assert.deepEqual(await healthy.json(), {
    data: { status: "ok" },
    error: null,
    meta: null,
  })
  assert.equal(healthy.headers.get("cache-control"), "no-store")
  assert.equal((await fetch(url, { method: "HEAD" })).status, 200)

  failure = new Error("password rejected by db.internal")
  const unhealthy = await fetch(url)
  const text = await unhealthy.text()
  assert.equal(unhealthy.status, 503)
  assert.ok(!/password|db\.internal|database/i.test(text), text)
  const { error } = errorEnvelopeSchema.parse(JSON.parse(text))
  assert.equal(error.code, "UNAVAILABLE")
  // The reason is in the log, under the request ID the caller has.
  const logged = logs.find(({ level }) => level === "error")
  assert.deepEqual(logged?.fields, {
    method: "GET",
    path: "/api/health",
    requestId: error.requestId,
    status: 503,
    err: failure,
  })

  failure = undefined
  assert.equal((await fetch(url)).status, 200)
  const refused = await fetch(url, { method: "POST" })
  assert.equal(refused.status, 405)
  assert.equal(refused.headers.get("allow"), "GET, HEAD")
})

test("a database that never answers makes the app unhealthy, and is asked once", async (t) => {
  let pings = 0
  const { address } = await start(t, {
    ping() {
      pings++
      return new Promise(() => {})
    },
  })
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => fetch(`${address}/api/health`))
  )
  for (const { status } of responses) assert.equal(status, 503)
  assert.equal((await fetch(`${address}/api/health`)).status, 503)
  assert.equal(pings, 1)
})

test("what isn't valid HTTP gets the Def9 envelope", async (t) => {
  const { send } = await start(t)
  const oversized = `GET / HTTP/1.1\r\nHost: localhost\r\nX-Big: ${"a".repeat(40_000)}\r\n\r\n`
  for (const [text, status, code] of [
    ["not http\r\n\r\n", 400, "INVALID_REQUEST"],
    [oversized, 431, "HEADERS_TOO_LARGE"],
  ] as const) {
    const [head, body] = (await send(text).closed).split("\r\n\r\n")
    assert.ok(head.startsWith(`HTTP/1.1 ${status} `), head)
    const { error } = errorEnvelopeSchema.parse(JSON.parse(body))
    assert.equal(error.code, code)
    assert.ok(head.includes(error.requestId))
  }
})

test("a request that takes too long to arrive is cut off", async (t) => {
  const app = Fastify({
    ...requestTimeoutOptions(300),
    clientErrorHandler: sendClientError,
  })
  t.after(() => app.close())
  app.post("/", () => "ok")
  const { port } = new URL(await app.listen({ port: 0, host: "127.0.0.1" }))
  for (const text of [
    "POST / HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{",
    "POST / HTTP/1.1\r\nHost: loc",
  ]) {
    const startedAt = performance.now()
    const socket = connect(Number(port), "127.0.0.1", () => socket.write(text))
    let received = ""
    for await (const chunk of socket.setEncoding("utf8")) received += chunk
    assert.match(received, /^HTTP\/1\.1 408 /)
    assert.match(received, /"code":"REQUEST_TIMEOUT"/)
    assert.ok(performance.now() - startedAt < 2000)
  }
})
