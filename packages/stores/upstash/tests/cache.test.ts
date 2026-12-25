import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer, type ServerResponse } from "node:http"
import { test, type TestContext } from "node:test"
import { inspect } from "node:util"

import { defineConfig } from "@def9/core"
import { upstashCache } from "@def9/upstash"

import { testCacheStore } from "../../../def9/tests/support/cache-store.ts"

const token = "hunter2"
const context = { logger: undefined as never, database: undefined }

type Received = { authorization?: string; command: (string | number)[] }

/** Answers like Upstash's REST API, from memory, unless the test takes over. */
async function startServer(
  t: TestContext,
  intercept: (received: Received, response: ServerResponse) => boolean = () =>
    false
) {
  const values = new Map<string, { value: string; expiresAt: number }>()
  const received: Received[] = []

  function run([name, key, value, , ttlMs]: string[]) {
    if (name === "PING") return "PONG"
    if (name === "DEL") return Number(values.delete(key))
    if (name === "SET") {
      values.set(key, { value, expiresAt: Date.now() + Number(ttlMs) })
      return "OK"
    }
    const entry = values.get(key)
    return entry && entry.expiresAt > Date.now() ? entry.value : null
  }

  const server = createServer(async (request, response) => {
    let body = ""
    for await (const chunk of request) body += chunk
    const { authorization } = request.headers
    const entry = { authorization, command: JSON.parse(body) }
    received.push(entry)
    if (intercept(entry, response)) return
    response.setHeader("content-type", "application/json")
    if (authorization !== `Bearer ${token}`) {
      response.statusCode = 401
      response.end('{"error":"WRONGPASS invalid password"}')
      return
    }
    response.end(JSON.stringify({ result: run(entry.command) }))
  }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => server.close())
  const address = server.address()
  assert.ok(address && typeof address === "object")
  return { url: `http://127.0.0.1:${address.port}`, received }
}

// Bun's inspect() leaves out some messages, so look at both.
const shown = (error: unknown) =>
  `${String(error)}\n${inspect(error, { depth: null })}`

test("upstashCache", async (t) => {
  const { url } = await startServer(t)
  await testCacheStore(t, () => upstashCache({ url, token }).open(context))
})

const server = process.env.TEST_UPSTASH_URL
test(
  "upstashCache in front of Redis",
  { skip: server ? false : "Run bun run test:redis" },
  (t) =>
    testCacheStore(t, () =>
      upstashCache({ url: server, token: process.env.TEST_UPSTASH_TOKEN }).open(
        context
      )
    )
)

test("each command is one request with the token", async (t) => {
  const { url, received } = await startServer(t)
  const store = await upstashCache({ url, token }).open(context)
  await store.set("key", "value", 1_500)
  assert.deepEqual(received.at(-1), {
    authorization: `Bearer ${token}`,
    command: ["SET", "key", "value", "PX", 1500],
  })
})

test("a wrong token stops the start, and isn't shown", async (t) => {
  const { url } = await startServer(t)
  await assert.rejects(
    async () => upstashCache({ url, token: "wrong-one" }).open(context),
    (error) =>
      shown(error).includes("Could not reach Upstash") &&
      shown(error).includes("WRONGPASS") &&
      !shown(error).includes("wrong-one")
  )
})

test("failures and answers of another kind are errors", async (t) => {
  let answer: (response: ServerResponse) => void = () => {}
  const { url } = await startServer(t, ({ command }, response) => {
    if (command[0] === "PING") return false
    answer(response)
    return true
  })
  const store = await upstashCache({ url, token }).open(context)
  const get = async () => store.get("key")
  answer = (response) => {
    response.statusCode = 400
    response.end('{"error":"ERR max daily request limit exceeded"}')
  }
  await assert.rejects(get, /refused GET: ERR max daily request/)
  answer = (response) => {
    response.statusCode = 502
    response.end("<html>Bad gateway</html>")
  }
  await assert.rejects(get, /status 502/)
  answer = (response) => response.end('{"result":12}')
  await assert.rejects(get)
  // The token must not follow a redirect to another host.
  answer = (response) => {
    response.writeHead(307, { location: "http://127.0.0.1:1" }).end()
  }
  await assert.rejects(get)
})

test("the config checks the URL and token, without showing the token", (t) => {
  const names = ["DEF9_UPSTASH_URL", "DEF9_UPSTASH_TOKEN"] as const
  const before = names.map((name) => process.env[name])
  t.after(() => {
    for (const [index, name] of names.entries()) {
      const value = before[index]
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })
  for (const name of names) delete process.env[name]
  const configure = (store = upstashCache()) =>
    defineConfig({ cache: { store }, modules: [] })

  assert.throws(() => configure(), /DEF9_UPSTASH_URL[^]*DEF9_UPSTASH_TOKEN/)
  configure(upstashCache({ url: "https://example.upstash.io", token }))
  process.env.DEF9_UPSTASH_URL = "https://example.upstash.io"
  process.env.DEF9_UPSTASH_TOKEN = token
  configure()
  process.env.DEF9_UPSTASH_TOKEN = `${token} ${token}`
  assert.throws(
    () => configure(),
    (error) => !shown(error).includes(token)
  )
  // Unencrypted, the token would be readable on the way.
  assert.throws(() => upstashCache({ url: "http://example.upstash.io", token }))
})
