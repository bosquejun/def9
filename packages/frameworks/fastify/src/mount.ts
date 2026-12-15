import { errorResponse, type RestAdapter } from "@def9/http"
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify"

export function mountFastify(app: FastifyInstance, adapter: RestAdapter) {
  async function sendResponse(response: Response, reply: FastifyReply) {
    reply.code(response.status)
    response.headers.forEach((value, name) => {
      if (name !== "set-cookie") reply.header(name, value)
    })
    const cookies = response.headers.getSetCookie()
    if (cookies.length) reply.header("set-cookie", cookies)
    return reply.send(await response.text())
  }

  async function handler(request: FastifyRequest, reply: FastifyReply) {
    const headers = new Headers()
    const { authorization, cookie } = request.headers
    if (authorization !== undefined) headers.set("authorization", authorization)
    if (cookie !== undefined) headers.set("cookie", cookie)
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

  for (const { prefix, routes } of adapter.scopes) {
    if (!routes.length) continue
    app.register(
      async (scope) => {
        scope.removeContentTypeParser("text/plain")
        scope.setErrorHandler((error, _request, reply) => {
          if (error instanceof Error && "code" in error) {
            switch (error.code) {
              case "FST_ERR_CTP_INVALID_JSON_BODY":
              case "FST_ERR_CTP_EMPTY_JSON_BODY":
                return sendResponse(
                  errorResponse(
                    400,
                    "INVALID_JSON",
                    "Expected a valid JSON body"
                  ),
                  reply
                )
              case "FST_ERR_CTP_INVALID_MEDIA_TYPE":
                return sendResponse(
                  errorResponse(
                    415,
                    "UNSUPPORTED_MEDIA_TYPE",
                    "Expected a JSON request body"
                  ),
                  reply
                )
            }
          }
          return reply.send(error)
        })
        for (const { method, path } of routes) {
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
