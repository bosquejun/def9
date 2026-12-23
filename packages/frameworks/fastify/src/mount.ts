import type { RestAdapter } from "@def9/http"
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify"

import { describeRequestError, sendError, sendResponse } from "./errors.ts"

/** The request headers the REST adapter reads. */
const forwardedHeaders = [
  "authorization",
  "cookie",
  "origin",
  "sec-fetch-site",
  "user-agent",
  "def9-tenant",
  "idempotency-key",
] as const

type Routes = RestAdapter["scopes"][number]["routes"]

export function mountFastify(app: FastifyInstance, adapter: RestAdapter) {
  const createHandler =
    (names: readonly string[]) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      const headers = new Headers()
      for (const name of names) {
        const value = request.headers[name]
        if (typeof value === "string") headers.set(name, value)
      }
      const response = await adapter.handle({
        method: request.method,
        // The protocol tells the REST adapter which session cookie to use.
        url: `${request.protocol}://${request.host}${request.url}`,
        body: request.body,
        headers,
        ip: request.ip,
      })
      return sendResponse(response, reply)
    }
  const handler = createHandler(forwardedHeaders)

  /** Webhooks, whose signature only fits the exact text the sender wrote. */
  function mountWebhooks(scope: FastifyInstance, routes: Routes) {
    scope.register(async (raw) => {
      raw.removeAllContentTypeParsers()
      raw.addContentTypeParser(
        "*",
        { parseAs: "string" },
        (_request, body, done) => done(null, body)
      )
      for (const { method, path, webhook } of routes) {
        if (!webhook) continue
        raw.route({
          method,
          url: path,
          prefixTrailingSlash: "no-slash",
          exposeHeadRoute: false,
          handler: createHandler([...forwardedHeaders, ...webhook.headers]),
        })
      }
    })
  }

  for (const { prefix, routes } of adapter.scopes) {
    if (!routes.length) continue
    app.register(
      async (scope) => {
        scope.removeContentTypeParser("text/plain")
        scope.setErrorHandler((error, request, reply) => {
          const known = describeRequestError(error)
          return known ? sendError(request, reply, ...known) : reply.send(error)
        })
        mountWebhooks(scope, routes)
        for (const { method, path, webhook } of routes) {
          if (webhook) continue
          scope.route({
            method,
            url: path,
            prefixTrailingSlash: "no-slash",
            exposeHeadRoute: false,
            handler,
          })
        }
        scope.setNotFoundHandler(handler)
      },
      { prefix }
    )
  }
  return app
}
