import type { CacheProvider } from "@def9/core/adapters"
import { z } from "zod"

import { connect, optionalEnv, redisEnv, urlSchema } from "./connection.ts"

const optionsSchema = z.strictObject({
  url: urlSchema
    .optional()
    .describe("Address of the server. Defaults to DEF9_REDIS_URL."),
})

/**
 * Keeps cached values in Redis, or a server that speaks its protocol, such as
 * Valkey. Every instance of the app shares them.
 */
export function redisCache(
  options: z.input<typeof optionsSchema> = {}
): CacheProvider {
  const { url } = optionsSchema.parse(options)
  return {
    env: url ? optionalEnv : redisEnv,
    // The address is read here, so commands that open no store run without one.
    async open({ logger }) {
      const address = url ?? redisEnv.values().DEF9_REDIS_URL
      if (!address) {
        throw new Error("Set DEF9_REDIS_URL to your Redis server's address")
      }
      const client = await connect(address, logger)
      return {
        get: (key) => client.get(key),
        async set(key, value, ttlMs) {
          await client.set(key, value, {
            expiration: { type: "PX", value: ttlMs },
          })
        },
        async delete(key) {
          await client.del(key)
        },
        async close() {
          if (client.isReady) await client.close()
          else if (client.isOpen) client.destroy()
        },
      }
    },
  }
}
