import assert from "node:assert/strict"
import { connect, createServer, type AddressInfo } from "node:net"
import { test, type TestContext } from "node:test"

import { createClient } from "@def9/client"
import { createQueryOptions } from "@def9/client/query"
import { MutationObserver, QueryClient } from "@tanstack/query-core"

import { contract, failure, startLibrary } from "./support/app.ts"

/**
 * Sits between the client and the app. While `dropping` is above 0, it cuts
 * the connection once the app has answered, so the client never learns what
 * the app did.
 */
async function startUnreliable(t: TestContext) {
  const network = { dropping: 0, dropped: 0 }
  const through = async (address: string) => {
    const { hostname, port } = new URL(address)
    const proxy = createServer((client) => {
      const app = connect(Number(port), hostname)
      client.pipe(app)
      app.on("data", (chunk) => {
        if (network.dropping === 0) return client.write(chunk)
        network.dropping--
        network.dropped++
        client.resetAndDestroy()
        app.destroy()
      })
      app.on("error", () => client.destroy())
      app.on("close", () => client.end())
      client.on("error", () => app.destroy())
      client.on("close", () => app.destroy())
    })
    await new Promise<void>((resolve) => proxy.listen(0, hostname, resolve))
    t.after(() => proxy.close())
    return `http://${hostname}:${(proxy.address() as AddressInfo).port}`
  }
  const library = await startLibrary(t, { through })
  await library.setUpAdmin()
  const titles = async () =>
    (await library.api.library.books.list()).data.map(({ title }) => title)
  return { ...library, network, titles }
}

test("a dropped connection is retried, and gets the first answer", async (t) => {
  const { api, network, titles } = await startUnreliable(t)
  network.dropping = 2
  const { data } = await api.library.order({ title: "Dune" })
  assert.equal(network.dropped, 2)
  assert.equal(data.title, "Dune")
  // The app handled the request that the client lost, and only that one.
  assert.deepEqual(await titles(), ["Dune"])
  assert.equal((await api.library.books.get({ id: data.id })).data.id, data.id)

  network.dropping = 1
  const error = await failure(api.library.order({ title: "taken" }))
  assert.equal(error.code, "ON_LOAN")
  assert.equal(network.dropped, 3)
})

test("other writes are never sent twice", async (t) => {
  const { api, network, titles } = await startUnreliable(t)
  network.dropping = 1
  const error = await failure(api.library.books.create({ title: "Emma" }))
  assert.equal(error.code, "NETWORK_ERROR")
  assert.equal(network.dropped, 1)
  assert.deepEqual(await titles(), ["Emma"])
})

test("each call has a key of its own, unless the caller names the request", async (t) => {
  const { api, titles } = await startUnreliable(t)
  const { order } = api.library
  await order({ title: "a" })
  await order({ title: "a" })
  const first = await order({ title: "b" }, { idempotencyKey: "mine" })
  const again = await order({ title: "b" }, { idempotencyKey: "mine" })
  assert.deepEqual(again, first)
  const other = await failure(order({ title: "c" }, { idempotencyKey: "mine" }))
  assert.equal(other.code, "IDEMPOTENCY_KEY_REUSED")
  assert.equal(other.kind, "unprocessable_entity")
  assert.deepEqual((await titles()).sort(), ["a", "a", "b"])
  // @ts-expect-error The app would refuse a key for this operation.
  await failure(api.library.lend({ id: "x" }, { idempotencyKey: "mine" }))
})

test("a mutation can name its requests too", async (t) => {
  const { api, titles } = await startUnreliable(t)
  const { library } = createQueryOptions(api)
  const run = (settings: Parameters<typeof library.order.mutationOptions>[0]) =>
    new MutationObserver(
      new QueryClient(),
      library.order.mutationOptions(settings)
    ).mutate({ title: "Dune" })
  const { id } = await run({ idempotencyKey: "one" })
  const named = await run({ idempotencyKey: ({ title }) => `order-${title}` })
  assert.notEqual(named.id, id)
  assert.equal((await run({ idempotencyKey: "one" })).id, id)
  assert.equal((await run({ idempotencyKey: () => "order-Dune" })).id, named.id)
  assert.equal((await titles()).length, 2)
  // @ts-expect-error Only an idempotent operation takes a key.
  library.lend.mutationOptions({ idempotencyKey: "one" })
})

test("gives up after a few seconds without an answer, and never repeats one", async (t) => {
  const waits: number[] = []
  const wait = globalThis.setTimeout
  t.after(() => void (globalThis.setTimeout = wait))
  globalThis.setTimeout = ((task: () => void, ms = 0) => {
    // Longer ones belong to connections that earlier tests left open.
    if (ms > 4000) return wait(task, ms)
    waits.push(ms)
    return wait(task, 0)
  }) as typeof wait

  const answered = (status: number, code: string) => () =>
    Response.json(
      { data: null, error: { code, message: code, details: null }, meta: null },
      { status, headers: { "retry-after": "1" } }
    )
  const lost = () => new Response("", { status: 502 })
  for (const [answer, code, expected] of [
    [lost, "INVALID_RESPONSE", [500, 1500, 4000]],
    [
      answered(409, "REQUEST_IN_PROGRESS"),
      "REQUEST_IN_PROGRESS",
      [1000, 1500, 4000],
    ],
    [answered(503, "CLOSED"), "CLOSED", []],
    [answered(500, "OUTCOME_UNKNOWN"), "OUTCOME_UNKNOWN", []],
    [answered(409, "ON_LOAN"), "ON_LOAN", []],
  ] as const) {
    const keys: (string | null)[] = []
    waits.length = 0
    const { library } = createClient({
      modules: { library: contract },
      baseUrl: "https://app.test",
      async fetch(_url, init) {
        keys.push(new Headers(init?.headers).get("idempotency-key"))
        return answer()
      },
    })
    const error = await failure(library.order({ title: "a" }))
    assert.equal(error.code, code)
    assert.deepEqual(waits, expected, code)
    assert.equal(keys.length, expected.length + 1)
    assert.equal(new Set(keys).size, 1)
    assert.match(keys[0] ?? "", /^[\w-]{21}$/)
  }
})

test("stops retrying when the caller cancels", async () => {
  const stop = new AbortController()
  const reason = new Error("The page closed")
  let sent = 0
  const { library } = createClient({
    modules: { library: contract },
    baseUrl: "https://app.test",
    async fetch() {
      sent++
      setTimeout(() => stop.abort(reason), 20)
      throw new TypeError("fetch failed")
    },
  })
  const started = Date.now()
  await assert.rejects(
    library.order({ title: "a" }, { signal: stop.signal }),
    reason
  )
  assert.equal(sent, 1)
  assert.ok(Date.now() - started < 400)
})
