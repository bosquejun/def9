import type { CacheProvider } from "@def9/core/adapters"
import { z } from "zod"

import {
  createClient,
  optionalEnv,
  tokenSchema,
  upstashEnv,
  urlSchema,
} from "./client.ts"

const optionsSchema = z.strictObject({
  url: urlSchema
    .optional()
    .describe("The database's REST URL. Defaults to DEF9_UPSTASH_URL."),
  token: tokenSchema
    .optional()
    .describe("The database's REST token. Defaults to DEF9_UPSTASH_TOKEN."),
})

const storedSchema = z.string().nullable()

/**
 * Keeps cached values in an Upstash Redis database, over HTTP. Every instance
 * of the app shares them, and none holds a connection open.
 */
export function upstashCache(
  options: z.input<typeof optionsSchema> = {}
): CacheProvider {
  const { url, token } = optionsSchema.parse(options)
  return {
    env: url && token ? optionalEnv : upstashEnv,
    // Read here, so commands that open no store run without them.
    async open() {
      const values = upstashEnv.values()
      const address = url ?? values.DEF9_UPSTASH_URL
      const secret = token ?? values.DEF9_UPSTASH_TOKEN
      if (!address || !secret) {
        throw new Error(
          "Set DEF9_UPSTASH_URL and DEF9_UPSTASH_TOKEN to your database's REST URL and token"
        )
      }
      const command = createClient(address, secret)
      try {
        await command("PING")
      } catch (cause) {
        throw new Error(
          "Could not reach Upstash. Check DEF9_UPSTASH_URL and DEF9_UPSTASH_TOKEN.",
          { cause }
        )
      }
      return {
        get: async (key) => storedSchema.parse(await command("GET", key)),
        async set(key, value, ttlMs) {
          await command("SET", key, value, "PX", ttlMs)
        },
        async delete(key) {
          await command("DEL", key)
        },
      }
    },
  }
}
