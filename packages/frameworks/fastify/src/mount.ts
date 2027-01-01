import { restRequestHeaders, type RestAdapter } from "@def9/http"
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify"

import { describeRequestError, sendError, sendResponse } from "./errors.ts"

type Routes = RestAdapter["scopes"][number]["routes"]

/** Cancel a partial upload without destroying the socket needed for the 413. */
function incomingBody(request: FastifyRequest) {
  const iterator = request.raw.iterator({ destroyOnReturn: false })
  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        const chunk = await iterator.next()
        if (chunk.done) controller.close()
        else controller.enqueue(chunk.value)
      },
      async cancel() {
        await iterator.return?.()
      },
    },
    { highWaterMark: 0 }
  )
}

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
  const handler = createHandler(restRequestHeaders)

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
          handler: createHandler([...restRequestHeaders, ...webhook.headers]),
        })
      }
    })
  }

  function mountTransfers(scope: FastifyInstance, routes: Routes) {
    scope.register(async (files) => {
      files.removeAllContentTypeParsers()
      // Leave the socket paused until the handler asks for bytes.
      files.addContentTypeParser("*", (_request, payload, done) =>
        done(null, payload)
      )
      for (const { method, path, transfer } of routes) {
        if (!transfer) continue
        files.route({
          method,
          url: path,
          prefixTrailingSlash: "no-slash",
          exposeHeadRoute: false,
          async handler(request, reply) {
            const headers = new Headers()
            for (const [key, value] of Object.entries(request.headers)) {
              if (typeof value === "string") headers.set(key, value)
              else if (Array.isArray(value))
                for (const entry of value) headers.append(key, entry)
            }
            const stream = method === "GET" ? null : incomingBody(request)
            const response = await adapter.handle({
              method,
              url: `${request.protocol}://${request.host}${request.url}`,
              headers,
              ip: request.ip,
              raw: { headers, body: stream, signal: request.signal },
            })
            // An early refusal may leave an arbitrary amount of data on the socket.
            if (method !== "GET" && !request.raw.complete)
              reply.header("connection", "close")
            return sendResponse(response, reply, transfer === "download")
          },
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
        mountTransfers(scope, routes)
        for (const { method, path, webhook, transfer } of routes) {
          if (webhook || transfer) continue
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
