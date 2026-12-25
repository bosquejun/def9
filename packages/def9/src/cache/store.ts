import { z } from "zod"

import { envDefinitionSchema } from "../app/env.ts"
import type { Logger } from "../app/logger.ts"
import type { DatabaseConnection } from "../app/providers.ts"

type Awaitable<Value> = Value | Promise<Value>

function callback<Callback>() {
  return z.custom<Callback>((value) => typeof value === "function")
}

export const cacheStoreSchema = z
  .looseObject({
    get: callback<
      (key: string) => Awaitable<string | null | undefined>
    >().describe(
      "Returns the text stored under a key, unchanged, or nothing when it is missing or expired."
    ),
    set: callback<
      (key: string, value: string, ttlMs: number) => Awaitable<void>
    >().describe(
      "Stores text under a key for ttlMs, in one atomic step. Replaces what was there, and its expiry."
    ),
    delete:
      callback<(key: string) => Awaitable<void>>().describe("Deletes a key."),
    close: callback<() => Awaitable<void>>()
      .optional()
      .describe("Releases the store's resources when the app closes."),
  })
  .describe("Keeps cached values as text.")
export type CacheStore = z.infer<typeof cacheStoreSchema>

export type CacheStoreContext = {
  logger: Logger
  /** The app's database connection, when it has one. */
  database: DatabaseConnection | undefined
}

export const cacheProviderSchema = z
  .strictObject({
    open: callback<
      (context: CacheStoreContext) => Awaitable<CacheStore>
    >().describe("Opens the store at app startup."),
    env: envDefinitionSchema.optional(),
  })
  .describe("Adapter that provides a store for cached values.")
export type CacheProvider = z.infer<typeof cacheProviderSchema>

export const cacheConfigSchema = z
  .strictObject({
    store: cacheProviderSchema
      .optional()
      .describe(
        "Where cached values live. Defaults to memoryCache(), which keeps them in this process."
      ),
    prefix: z
      .string()
      .min(1)
      .max(100)
      .optional()
      .describe(
        'Starts every key. Give each app and environment its own when they share a store. Defaults to "def9:".'
      ),
  })
  .describe("Where modules keep cached values.")

const memoryOptionsSchema = z.strictObject({
  maxKeys: z
    .int()
    .min(1)
    .default(10_000)
    .describe(
      "Most values to keep. The one used longest ago is dropped to make room. Defaults to 10,000."
    ),
})

/**
 * Keeps cached values in this process, the default. They are gone after a
 * restart, and each instance of an app has its own.
 */
export function memoryCache(
  options: z.input<typeof memoryOptionsSchema> = {}
): CacheProvider {
  const { maxKeys } = memoryOptionsSchema.parse(options)
  return {
    open() {
      // Map keeps insertion order, so the first entry was used longest ago.
      const entries = new Map<string, { value: string; expiresAt: number }>()
      return {
        get(key) {
          const entry = entries.get(key)
          if (!entry) return undefined
          entries.delete(key)
          if (entry.expiresAt <= Date.now()) return undefined
          entries.set(key, entry)
          return entry.value
        },
        set(key, value, ttlMs) {
          entries.delete(key)
          if (entries.size >= maxKeys) {
            for (const oldest of entries.keys()) {
              entries.delete(oldest)
              break
            }
          }
          entries.set(key, { value, expiresAt: Date.now() + ttlMs })
        },
        delete(key) {
          entries.delete(key)
        },
      }
    },
  }
}
