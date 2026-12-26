import { createHostProtection, type HostProtectionOptions } from "@def9/http"
import type { FastifyInstance, FastifyRequest } from "fastify"

import { sendHostResponse } from "./errors.ts"

/**
 * Applies Def9's browser protections to every response of a Fastify instance,
 * whichever route answers. On your own server, call it in the scope that
 * `mountFastify()` uses, because its content policy blocks scripts on pages.
 */
export function protectFastify(
  app: FastifyInstance,
  options: HostProtectionOptions = {}
) {
  const protection = createHostProtection(options)
  const protect = (request: FastifyRequest) =>
    protection({
      method: request.method,
      url: request.url,
      host: request.host,
      secure: request.protocol === "https",
      headers: request.headers,
    })
  app.addHook("onRequest", async (request, reply) => {
    const { headers, response } = protect(request)
    reply.headers(headers)
    if (response) return sendHostResponse(request, reply, response)
  })
  return protect
}
