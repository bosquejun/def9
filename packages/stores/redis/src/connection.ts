import { defineEnv } from "@def9/core"
import type { CacheStoreContext } from "@def9/core/adapters"
import { createClient } from "@redis/client"
import { z } from "zod"

export const urlSchema = z
  .string("Set it to your server's address, such as redis://localhost:6379")
  .refine(
    (value) => /^rediss?:\/\//.test(value) && URL.canParse(value),
    "Use an address such as redis://localhost:6379, or rediss:// for an encrypted connection"
  )

/** Environment variables the Redis stores read. */
export const redisEnv = defineEnv({
  DEF9_REDIS_URL: urlSchema
    .describe("Address of the Redis server, with its user and password.")
    .meta({ secret: true }),
})
/** For a config that has the address itself. */
export const optionalEnv = defineEnv({
  DEF9_REDIS_URL: redisEnv.schema.shape.DEF9_REDIS_URL.optional(),
})

/** Connects once, then reconnects on its own for as long as the app runs. */
export async function connect(
  url: string,
  logger: CacheStoreContext["logger"]
) {
  let connected = false
  let down = false
  const client = createClient({
    url,
    // Fails at once while disconnected, instead of holding requests up.
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 5_000,
      // A server that is missing at startup is a mistake to report.
      reconnectStrategy: (retries, cause) =>
        connected ? Math.min(100 * 2 ** Math.min(retries, 5), 2_000) : cause,
    },
  })
  client.on("error", (err) => {
    // Every failed attempt to reconnect ends up here, so report only the first.
    if (!connected || down) return
    down = true
    logger.error("Def9: lost the connection to Redis. Reconnecting.", { err })
  })
  client.on("ready", () => {
    if (down) logger.info("Def9: connected to Redis again.")
    connected = true
    down = false
  })
  try {
    await client.connect()
  } catch (cause) {
    if (client.isOpen) client.destroy()
    throw new Error(
      "Could not connect to Redis. Check DEF9_REDIS_URL and that the server is running.",
      { cause }
    )
  }
  return client
}
