import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify"

import { sendError } from "./errors.ts"

/** The hostname in a Host header or listen address, or undefined when malformed. */
function hostnameOf(host: string) {
  const address = /^[^[]*:.*:/.test(host) ? `[${host}]` : host
  return URL.canParse(`http://${address}`)
    ? new URL(`http://${address}`).hostname
    : undefined
}

function isLocal(hostname: string | undefined) {
  return (
    hostname !== undefined &&
    (hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      /^127\.\d+\.\d+\.\d+$/.test(hostname) ||
      hostname === "[::1]")
  )
}

/** Sets the headers that stop browsers from sniffing, framing, or embedding responses. */
export function setSecurityHeaders(
  request: FastifyRequest,
  reply: FastifyReply,
  docsPrefix?: string
) {
  const [path] = request.url.split("?")
  const docs =
    docsPrefix !== undefined &&
    (path === docsPrefix || path.startsWith(`${docsPrefix}/`))
  reply.headers({
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "cross-origin-resource-policy": "same-origin",
    // The API reference runs its own scripts, which default-src would block.
    "content-security-policy": docs
      ? "frame-ancestors 'none'"
      : "default-src 'none'; frame-ancestors 'none'",
  })
  if (request.protocol === "https") {
    reply.header("strict-transport-security", "max-age=31536000")
  }
}

/** Protects every response of the host, whichever route answers. */
export function protectHost(
  app: FastifyInstance,
  {
    host,
    behindProxy,
    allowedOrigins,
    docsPrefix,
  }: {
    host: string
    behindProxy: boolean
    allowedOrigins: readonly string[]
    docsPrefix?: string
  }
) {
  // A site can point its own name at 127.0.0.1 to reach a server that only
  // listens locally. Behind a trusted proxy, the proxy decides which names work.
  const localOnly = isLocal(hostnameOf(host)) && !behindProxy
  const allowedHosts = new Set(
    allowedOrigins.map((origin) => new URL(origin).hostname)
  )
  app.addHook("onRequest", async (request, reply) => {
    setSecurityHeaders(request, reply, docsPrefix)
    if (!localOnly) return
    const hostname = hostnameOf(request.host)
    if (isLocal(hostname) || allowedHosts.has(hostname ?? "")) return
    return sendError(
      request,
      reply,
      403,
      "HOST_NOT_ALLOWED",
      "This server only answers to localhost. Behind a proxy, set trustProxy. To use another name, add its origin to security.allowedOrigins."
    )
  })
}
