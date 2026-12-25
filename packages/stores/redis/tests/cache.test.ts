import assert from "node:assert/strict"
import { connect as dial, createServer, type Socket } from "node:net"
import { once } from "node:events"
import { test, type TestContext } from "node:test"
import { inspect } from "node:util"

import { defineConfig, defineLogger } from "@def9/core"
import type { LogRecord } from "@def9/core/adapters"
import { createLogger } from "@def9/core/server"
import { redisCache } from "@def9/redis"

import { testCacheStore } from "../../../def9/tests/support/cache-store.ts"

/** A Redis server to test on. The tests that need one are skipped without it. */
const server = process.env.TEST_REDIS_URL ?? ""
const onServer = {
  skip: server ? false : "Set TEST_REDIS_URL, or run bun run test:redis",
}
const secret = "hunter2"

function recorder() {
  const logs: LogRecord[] = []
  const logger = createLogger(
    defineLogger({ write: (record) => void logs.push(record) })
  )
  return { logs, context: { logger, database: undefined } }
}

// Bun's inspect() leaves out some messages, so look at both.
const shown = (error: unknown) =>
  `${String(error)}\n${inspect(error, { depth: null })}`

function setUrl(t: TestContext, value?: string) {
  const before = process.env.DEF9_REDIS_URL
  t.after(() => {
    if (before === undefined) delete process.env.DEF9_REDIS_URL
    else process.env.DEF9_REDIS_URL = before
  })
  if (value === undefined) delete process.env.DEF9_REDIS_URL
  else process.env.DEF9_REDIS_URL = value
}

const configure = (store = redisCache()) =>
  defineConfig({ cache: { store }, modules: [] })

test("the config needs DEF9_REDIS_URL unless it has the address itself", (t) => {
  setUrl(t)
  assert.throws(() => configure(), /DEF9_REDIS_URL/)
  configure(redisCache({ url: "redis://localhost" }))
  process.env.DEF9_REDIS_URL = "rediss://localhost:6380"
  configure()
})

test("a wrong address fails without showing its password", (t) => {
  for (const address of [
    `http://app:${secret}@localhost`,
    `redis://app:${secret}@local host`,
    `app:${secret}@localhost`,
  ]) {
    const hidden = (error: unknown) => !shown(error).includes(secret)
    setUrl(t, address)
    assert.throws(() => configure(), hidden)
    assert.throws(() => redisCache({ url: address }), hidden)
  }
})

test("a server that can't be reached stops the start", async () => {
  // Nothing listens on port 1.
  const provider = redisCache({ url: `redis://app:${secret}@127.0.0.1:1` })
  await assert.rejects(
    async () => provider.open(recorder().context),
    (error) =>
      shown(error).includes("Could not connect to Redis") &&
      !shown(error).includes(secret)
  )
})

test("redisCache", onServer, (t) =>
  testCacheStore(t, () => redisCache({ url: server }).open(recorder().context))
)

test("a wrong password stops the start", onServer, async () => {
  const url = new URL(server)
  url.password = secret
  await assert.rejects(
    async () => redisCache({ url: url.href }).open(recorder().context),
    /Could not connect to Redis/
  )
})

test(
  "a lost connection fails at once, then comes back",
  onServer,
  async (t) => {
    const target = new URL(server)
    const sockets = new Set<Socket>()
    let online = true
    const proxy = createServer((socket) => {
      if (!online) return void socket.destroy()
      const upstream = dial(Number(target.port), target.hostname)
      for (const end of [socket, upstream]) {
        sockets.add(end)
        end.on("error", () => {})
        end.on("close", () => {
          socket.destroy()
          upstream.destroy()
        })
      }
      socket.pipe(upstream).pipe(socket)
    }).listen(0, "127.0.0.1")
    await once(proxy, "listening")
    const address = proxy.address()
    assert.ok(address && typeof address === "object")
    const url = new URL(server)
    url.port = String(address.port)

    const { logs, context } = recorder()
    const store = await redisCache({ url: url.href }).open(context)
    t.after(async () => {
      await store.close?.()
      proxy.close()
    })
    await store.set("kept", "1", 60_000)

    online = false
    for (const socket of sockets) socket.destroy()
    await new Promise((resolve) => setTimeout(resolve, 500))
    const before = Date.now()
    await assert.rejects(async () => store.get("kept"))
    assert.ok(Date.now() - before < 200)

    online = true
    const deadline = Date.now() + 10_000
    while (!logs.some(({ level }) => level === "info")) {
      assert.ok(Date.now() < deadline, "The store did not reconnect")
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    assert.equal(await store.get("kept"), "1")
    // One line for the outage, however many attempts it took.
    assert.deepEqual(
      logs.map(({ level }) => level),
      ["error", "info"]
    )
  }
)

test("closing twice is harmless", onServer, async () => {
  const store = await redisCache({ url: server }).open(recorder().context)
  await store.close?.()
  await store.close?.()
})
