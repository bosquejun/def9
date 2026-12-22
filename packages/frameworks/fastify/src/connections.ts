import type { Socket } from "node:net"

import type { Logger } from "@def9/core/server"
import type { FastifyInstance } from "fastify"

/**
 * Server options that limit how long a client may take to send a whole
 * request, so slow senders can't hold every connection. Bodies are at most
 * 1 MiB. Handlers aren't limited.
 */
export function requestTimeoutOptions(timeoutMs = 30_000) {
  return {
    requestTimeout: timeoutMs,
    http: {
      requestTimeout: timeoutMs,
      // Node uses the larger of the two for the whole request, and this one
      // defaults to 60 seconds.
      headersTimeout: timeoutMs,
      connectionsCheckingInterval: Math.min(timeoutMs, 5000),
    },
  }
}

/**
 * Returns a function that stops the host: no new connections, then up to
 * `timeoutMs` for requests in progress, then the remaining connections are cut.
 */
export function createHostShutdown(
  app: FastifyInstance,
  { logger, timeoutMs }: { logger: Logger; timeoutMs: number }
) {
  let closing = false
  // Browsers open connections ahead of use. Node 24 doesn't count these as
  // idle, so it would wait for a request that may never come.
  const unused = new Set<Socket>()
  app.server.on("connection", (socket) => {
    unused.add(socket)
    socket.once("close", () => unused.delete(socket))
  })
  app.server.on("request", ({ socket }) => unused.delete(socket))
  app.addHook("onSend", async (_request, reply) => {
    // Otherwise a client that keeps its connection open would hold up the stop.
    if (closing) reply.header("connection", "close")
  })

  return async () => {
    closing = true
    const timer = setTimeout(() => {
      logger.warn(
        `Def9: some requests were still open ${timeoutMs / 1000} seconds after the app began to stop, so their connections were cut.`
      )
      app.server.closeAllConnections()
    }, timeoutMs)
    try {
      const closed = app.close()
      for (const socket of unused) socket.destroy()
      await closed
    } finally {
      clearTimeout(timer)
    }
  }
}
