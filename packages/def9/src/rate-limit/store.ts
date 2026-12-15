import { z } from "zod"

import { envDefinitionSchema } from "../app/env.ts"
import type { Logger } from "../app/logger.ts"
import type { DatabaseConnection } from "../app/providers.ts"

type Awaitable<Value> = Value | Promise<Value>

function callback<Callback>() {
  return z.custom<Callback>((value) => typeof value === "function")
}

const counterSchema = z.object({
  count: z.number(),
  resetAt: z.number(),
})
export type RateLimitCounter = z.infer<typeof counterSchema>

export const rateLimitStoreSchema = z
  .looseObject({
    add: callback<
      (
        key: string,
        amount: 1 | -1,
        windowMs: number
      ) => Awaitable<RateLimitCounter>
    >().describe(
      "Changes a counter and returns its new count and reset time, in one atomic step. Adding to a missing or expired counter starts a window of windowMs. Later changes keep the window. Subtracting never goes below zero or starts a window."
    ),
    reset:
      callback<(key: string) => Awaitable<void>>().describe(
        "Deletes a counter."
      ),
    close: callback<() => Awaitable<void>>()
      .optional()
      .describe("Releases the store's resources when the app closes."),
  })
  .describe("Keeps the counters behind rate limits.")
export type RateLimitStore = z.infer<typeof rateLimitStoreSchema>

export type RateLimitStoreContext = {
  logger: Logger
  /** The app's database connection, when it has one. */
  database: DatabaseConnection | undefined
}

export const rateLimitProviderSchema = z
  .strictObject({
    open: callback<
      (context: RateLimitStoreContext) => Awaitable<RateLimitStore>
    >().describe("Opens the store at app startup."),
    env: envDefinitionSchema.optional(),
  })
  .describe("Adapter that provides a store for rate limit counters.")
export type RateLimitProvider = z.infer<typeof rateLimitProviderSchema>

const sweepMs = 60_000

const memoryOptionsSchema = z.strictObject({
  maxKeys: z
    .int()
    .min(1)
    .default(100_000)
    .describe(
      "Most counters to keep. The oldest is dropped to make room. Defaults to 100,000."
    ),
})

/**
 * Keeps rate limit counters in this process, the default. They start over on a
 * restart, and several instances of an app each count on their own.
 */
export function memoryRateLimit(
  options: z.input<typeof memoryOptionsSchema> = {}
): RateLimitProvider {
  const { maxKeys } = memoryOptionsSchema.parse(options)
  return {
    open() {
      const counters = new Map<string, RateLimitCounter>()
      let sweptAt = Date.now()

      function sweep(now: number) {
        if (now - sweptAt < sweepMs) return
        sweptAt = now
        for (const [key, { resetAt }] of counters) {
          if (resetAt <= now) counters.delete(key)
        }
      }

      return {
        add(key, amount, windowMs) {
          const now = Date.now()
          sweep(now)
          const current = counters.get(key)
          if (current && current.resetAt > now) {
            current.count = Math.max(current.count + amount, 0)
            return { ...current }
          }
          counters.delete(key)
          if (amount < 0) return { count: 0, resetAt: now }
          if (counters.size >= maxKeys) {
            for (const oldest of counters.keys()) {
              counters.delete(oldest)
              break
            }
          }
          const started = { count: 1, resetAt: now + windowMs }
          counters.set(key, started)
          return { ...started }
        },
        reset(key) {
          counters.delete(key)
        },
      }
    },
  }
}
