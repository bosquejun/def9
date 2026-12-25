import { createHash } from "node:crypto"

import { z } from "zod"

import type { Logger } from "../app/logger.ts"
import type { Module } from "../contract/module.ts"
import { afterCommit, inTransaction } from "../data/transaction.ts"
import { windowMs } from "../rate-limit/rules.ts"
import type { CacheDefinition } from "./definition.ts"
import { cacheStoreSchema, memoryCache, type CacheStore } from "./store.ts"

/** Which value of a cache. Stored only as a hash. */
export type CacheKey = string | readonly string[]

const keySchema = z.union([z.string(), z.array(z.string()).min(1)])

/** Keeps values in the module's own caches. */
export type ServiceCache<Definition extends Module> = {
  /**
   * Returns the value kept under the key, or loads it and keeps it for the
   * cache's `ttl`. Calls for the same key at the same time share one load.
   * Inside `transaction()` it always loads, and keeps nothing.
   */
  remember<Value extends z.ZodType>(
    cache: CacheDefinition<Definition, Value>,
    key: CacheKey,
    load: () => z.output<Value> | Promise<z.output<Value>>
  ): Promise<z.output<Value>>
  /**
   * Drops the value kept under the key, so the next call loads it again.
   * Inside `transaction()`, it is dropped once that commits.
   */
  delete(cache: CacheDefinition<Definition>, key: CacheKey): Promise<void>
}

type Loaded = { text: string; value: unknown }

/** Reads stored text. Throws when it isn't what the schema expects. */
async function decode(schema: z.ZodType, text: string): Promise<unknown> {
  const stored = JSON.parse(text) as { value?: unknown }
  return z.decodeAsync(schema, stored.value)
}

/** Turns a loaded value into text and back, so a first call returns what later ones will. */
async function roundTrip(
  schema: z.ZodType,
  name: string,
  loaded: unknown
): Promise<Loaded> {
  try {
    const value = await z.encodeAsync(schema, loaded)
    const text = JSON.stringify({ value })
    return { text, value: await decode(schema, text) }
  } catch (cause) {
    throw new Error(
      `Cache ${name} loaded a value that doesn't match its schema or can't be stored as JSON. Use ISO strings or z.codec() for dates, and no transforms.`,
      { cause }
    )
  }
}

/** Longest wait for the store, so a slow one can't hold up the app. */
const storeTimeoutMs = 1_000

async function withTimeLimit<Result>(task: Result | Promise<Result>) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No answer within ${storeTimeoutMs} ms`)),
      storeTimeoutMs
    )
  })
  try {
    return await Promise.race([task, expired])
  } finally {
    clearTimeout(timer)
  }
}

/** An app's cache. The store opens on first use and is shared by every module. */
export function createCache({
  logger,
  prefix = "def9:",
  open = () => memoryCache().open({ logger, database: undefined }),
}: {
  logger: Logger
  prefix?: string
  open?: () => CacheStore | Promise<CacheStore>
}) {
  let opening: Promise<CacheStore> | undefined
  const loads = new Map<string, Promise<Loaded>>()
  const names = new Map<string, CacheDefinition>()

  function store() {
    return (opening ??= (async () => {
      const opened = await open()
      cacheStoreSchema.parse(opened)
      return opened
    })())
  }

  /** The app works without its cache, so a broken store only costs a load. */
  async function withStore<Result>(
    problem: string,
    use: (store: CacheStore) => Result | Promise<Result>
  ) {
    try {
      const opened = await store()
      return await withTimeLimit(use(opened))
    } catch (err) {
      logger.error(`Def9: the cache store failed, so ${problem}.`, { err })
      return undefined
    }
  }

  /** Checks that the module may use the cache here, and names the stored value. */
  function locate(
    module: Module,
    tenant: string | undefined,
    cache: CacheDefinition,
    key: CacheKey
  ) {
    if (cache.module !== module) {
      throw new Error(`Module ${module.id} can only use its own caches`)
    }
    const name = `${module.id}.${cache.name}`
    const known = names.get(name)
    if (known && known !== cache) {
      throw new Error(`Module ${module.id} has two caches named ${cache.name}`)
    }
    names.set(name, cache)
    if (cache.tenant && tenant === undefined) {
      throw new Error(
        `Cache ${name} keeps values per tenant, but this call runs outside one. Call it from an operation that declares tenant: "required".`
      )
    }
    if (cache.tenant === undefined && tenant !== undefined) {
      throw new Error(
        `Cache ${name} is used inside a tenant. Set tenant: true to keep each tenant's values apart, or tenant: false if every tenant may share them.`
      )
    }
    const subject = [cache.tenant ? tenant : null, keySchema.parse(key)]
    const digest = createHash("sha256")
      .update(JSON.stringify(subject))
      .digest("base64url")
    return {
      name,
      storeKey: `${prefix}cache:${module.id}:${cache.name}:${digest}`,
    }
  }

  async function readStored(cache: CacheDefinition, storeKey: string) {
    const text = await withStore("a value was loaded again", (store) =>
      store.get(storeKey)
    )
    if (typeof text !== "string") return undefined
    try {
      return { text, value: await decode(cache.value, text) }
    } catch {
      // An earlier version of the app stored another shape.
      return undefined
    }
  }

  async function readOrLoad(
    cache: CacheDefinition,
    storeKey: string,
    load: () => Promise<Loaded>,
    isCurrent: () => boolean
  ): Promise<Loaded> {
    const stored = await readStored(cache, storeKey)
    if (stored) return stored
    const loaded = await load()
    // Not when it was deleted meanwhile, because it may already be out of date.
    if (isCurrent()) {
      await withStore("a value was not kept", (store) =>
        store.set(storeKey, loaded.text, windowMs(cache.ttl))
      )
    }
    return loaded
  }

  return {
    /** Opens the store, so a store that can't start stops the app from starting. */
    async start() {
      await store()
    },
    async close() {
      const opened = await opening?.catch(() => undefined)
      await opened?.close?.()
    },
    /** The cache a module's services receive, in one tenant or outside any. */
    forModule(module: Module, tenant?: string): ServiceCache<Module> {
      return {
        async remember(cache, key, load) {
          type Value = z.output<typeof cache.value>
          const { name, storeKey } = locate(module, tenant, cache, key)
          const fresh = async () => roundTrip(cache.value, name, await load())
          // Others must not see changes that could still be rolled back, and
          // this caller must see its own.
          if (inTransaction()) return (await fresh()).value as Value

          const shared = loads.get(storeKey)
          // Decoded again, so callers never share one object.
          if (shared) {
            return (await decode(cache.value, (await shared).text)) as Value
          }

          const loading = readOrLoad(
            cache,
            storeKey,
            fresh,
            () => loads.get(storeKey) === loading
          )
          loads.set(storeKey, loading)
          try {
            return (await loading).value as Value
          } finally {
            if (loads.get(storeKey) === loading) loads.delete(storeKey)
          }
        },
        async delete(cache, key) {
          const { storeKey } = locate(module, tenant, cache, key)
          await afterCommit(async () => {
            loads.delete(storeKey)
            await withStore(
              "a value that changed may be used until it expires",
              (store) => store.delete(storeKey)
            )
          })
        },
      }
    },
  }
}

export type Cache = ReturnType<typeof createCache>
