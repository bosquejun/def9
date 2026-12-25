import assert from "node:assert/strict"
import { test } from "node:test"

import { defineConfig, defineModule, memoryCache } from "@def9/core"
import type { CacheStore } from "@def9/core/adapters"
import { defineCache } from "@def9/core/server"
import { z } from "zod"

import { testCacheStore } from "./support/cache-store.ts"
import { counts, library, spyStore, startLibrary } from "./support/library.ts"

const context = { logger: undefined as never, database: undefined }

test("memoryCache", (t) => testCacheStore(t, () => memoryCache().open(context)))

test("the memory store drops the value used longest ago", async () => {
  const store = await memoryCache({ maxKeys: 2 }).open(context)
  await store.set("a", "1", 60_000)
  await store.set("b", "2", 60_000)
  await store.get("a")
  await store.set("c", "3", 60_000)
  assert.equal(await store.get("b"), undefined)
  assert.equal(await store.get("a"), "1")
  assert.equal(await store.get("c"), "3")
})

test("a value is loaded once until it is deleted", async (t) => {
  const { app, state, count, changed } = await startLibrary()
  t.after(() => app.close())
  assert.equal(await count(), 1)
  state.books = 2
  assert.equal(await count(), 1)
  assert.equal(await count("b"), 2)
  await changed()
  assert.equal(await count(), 2)
  assert.equal(state.loads, 3)
})

test("keys carry the app's prefix, the module and a hash", async (t) => {
  const { values, ttls, provider } = spyStore()
  const { app, count } = await startLibrary({ store: provider, prefix: "my:" })
  t.after(() => app.close())
  values.clear()
  await count("someone@example.com")
  const [key] = values.keys()
  assert.match(key, /^my:cache:library:counts:[\w-]{43}$/)
  assert.equal(ttls.at(-1), 60_000)
})

test("a key in parts never matches another one", async (t) => {
  const { app, remember } = await startLibrary()
  t.after(() => app.close())
  const keys = ["a,b", ["a", "b"], ["ab"], ["a,b"], ["a", "b", ""]]
  for (const [books, key] of keys.entries()) {
    assert.deepEqual(await remember(counts, key, () => ({ books })), { books })
  }
})

test("simultaneous calls share one load, but not one object", async (t) => {
  const { app, remember } = await startLibrary()
  t.after(() => app.close())
  let loads = 0
  const load = async () => {
    loads++
    await new Promise((resolve) => setTimeout(resolve, 20))
    return { books: 5 }
  }
  const results = await Promise.all(
    Array.from({ length: 10 }, () => remember(counts, "slow", load))
  )
  assert.equal(loads, 1)
  assert.equal(new Set(results).size, 10)
  for (const result of results) assert.deepEqual(result, { books: 5 })
})

test("a value deleted while it loads is not kept", async (t) => {
  const { app, cache, remember } = await startLibrary()
  t.after(() => app.close())
  let started!: () => void
  const loading = new Promise<void>((resolve) => (started = resolve))
  let finish!: () => void
  const finished = new Promise<void>((resolve) => (finish = resolve))
  const old = remember(counts, "race", async () => {
    started()
    await finished
    return { books: 1 }
  })
  await loading
  await cache.delete(counts, "race")
  finish()
  assert.deepEqual(await old, { books: 1 })
  assert.deepEqual(await remember(counts, "race", () => ({ books: 2 })), {
    books: 2,
  })
})

test("a failed load is thrown and not kept", async (t) => {
  const { app, remember } = await startLibrary()
  t.after(() => app.close())
  await assert.rejects(
    remember(counts, "fails", () => {
      throw new Error("No such shelf")
    }),
    /No such shelf/
  )
  assert.deepEqual(await remember(counts, "fails", () => ({ books: 3 })), {
    books: 3,
  })
})

test("a first call returns what later ones will", async (t) => {
  const { app, remember } = await startLibrary()
  t.after(() => app.close())
  const extra = { books: 1, secret: "x" }
  assert.deepEqual(await remember(counts, "extra", () => extra), { books: 1 })

  const nothing = defineCache(library, {
    name: "nothing",
    value: z.string().nullish(),
    ttl: "1m",
  })
  let loads = 0
  for (const value of [null, undefined]) {
    const load = () => {
      loads++
      return value
    }
    assert.equal(await remember(nothing, String(value), load), value)
    assert.equal(await remember(nothing, String(value), load), value)
  }
  assert.equal(loads, 2)

  const dates = defineCache(library, {
    name: "dates",
    value: z.codec(z.iso.datetime(), z.date(), {
      decode: (text) => new Date(text),
      encode: (date) => date.toISOString(),
    }),
    ttl: "1m",
  })
  const day = new Date("2030-01-01T00:00:00Z")
  assert.deepEqual(await remember(dates, "day", () => day), day)
  assert.deepEqual(await remember(dates, "day", () => new Date(0)), day)
})

test("a value that can't be stored is an error at once", async (t) => {
  const { app, remember } = await startLibrary()
  t.after(() => app.close())
  const dates = defineCache(library, {
    name: "raw-dates",
    value: z.date(),
    ttl: "1m",
  })
  await assert.rejects(
    remember(dates, "day", () => new Date()),
    /library\.raw-dates.*ISO strings/
  )
  await assert.rejects(
    remember(counts, "wrong", () => ({ books: "one" }) as never),
    /library\.counts/
  )
})

test("a stored value in an older shape is loaded again", async (t) => {
  const { values, provider } = spyStore()
  const { app, count, state, logs } = await startLibrary({ store: provider })
  t.after(() => app.close())
  await count()
  for (const stored of ['{"value":{"total":1}}', "not json", "null"]) {
    for (const key of values.keys()) values.set(key, stored)
    state.books++
    assert.equal(await count(), state.books)
  }
  assert.deepEqual(logs, [])
})

test("the app works while its store is broken", async (t) => {
  const broken = () => {
    throw new Error("Connection lost")
  }
  const { provider } = spyStore({ get: broken, set: broken, delete: broken })
  const { app, count, changed, state, logs } = await startLibrary({
    store: provider,
  })
  t.after(() => app.close())
  logs.length = 0
  assert.equal(await count(), 1)
  state.books = 2
  await changed()
  assert.equal(await count(), 2)
  assert.equal(logs.length, 5)
  assert.ok(logs.every(({ level }) => level === "error"))
})

test("a store that never answers is given up on", async (t) => {
  const { provider } = spyStore({ delete: () => new Promise(() => {}) })
  const { app, changed, logs } = await startLibrary({ store: provider })
  t.after(() => app.close())
  await changed()
  assert.match(logs.at(-1)?.message ?? "", /cache store failed/)
})

test("a store opens with the app, stops a broken start, and closes", async () => {
  let closed = 0
  const { provider } = spyStore({ close: () => void closed++ })
  const { app } = await startLibrary({ store: provider })
  await app.close()
  assert.equal(closed, 1)
  await assert.rejects(
    startLibrary({
      store: {
        open: () => {
          throw new Error("No such server")
        },
      },
    }),
    /No such server/
  )
  await assert.rejects(
    startLibrary({ store: { open: () => ({}) as CacheStore } })
  )
})

test("a module uses only its own caches, one per name", async (t) => {
  const { app, remember } = await startLibrary()
  t.after(() => app.close())
  const other = defineModule({ id: "other", contract: library.contract })
  const options = { name: "counts", value: z.number(), ttl: "1m" } as const
  await assert.rejects(
    remember(defineCache(other, options) as never, "a", () => 1 as never),
    /only use its own caches/
  )
  await assert.rejects(
    remember(defineCache(library, options), "a", () => 1),
    /two caches named counts/
  )
})

test("definitions and settings are checked", () => {
  const value = z.number()
  assert.throws(() => defineCache(library, { name: "a:b", value, ttl: "1m" }))
  assert.throws(() =>
    defineCache(library, { name: "a", value, ttl: "soon" as never })
  )
  assert.throws(() => memoryCache({ maxKeys: 0 }))
  assert.throws(() => defineConfig({ cache: { prefix: "" }, modules: [] }))
  assert.throws(() =>
    defineConfig({ cache: { store: {} as never }, modules: [] })
  )
})
