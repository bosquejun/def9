import {
  createOpenApiDocument,
  createRestAdapter,
  errorResponse,
  restOptionsSchema,
  type RestAdapter,
} from "@def9/http"
import type { FrameworkProvider } from "def9"
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify"
import { z } from "zod"

const scalarOptionsSchema = z.strictObject({
  routePrefix: z
    .templateLiteral(["/", z.string()])
    .refine(
      (path) => /^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/?)?$/.test(path),
      "Expected an absolute path with static segments"
    )
    .default("/api/docs"),
  title: z.string().min(1).optional(),
  version: z.string().min(1).optional(),
})

const fastifyOptionsSchema = z.strictObject({
  host: z.string().min(1).default("127.0.0.1"),
  port: z.int().min(0).max(65535).default(39490),
  rest: z.record(z.string(), restOptionsSchema).default({}),
  scalar: z.union([z.boolean(), scalarOptionsSchema]).default(false),
})

export function fastify(
  options: z.input<typeof fastifyOptionsSchema> = {}
): FrameworkProvider {
  const { host, port, rest, scalar } = fastifyOptionsSchema.parse(options)
  const overrides = new Map(Object.entries(rest))

  return {
    create() {
      const app = Fastify()
      return {
        async mount(modules) {
          for (const id of overrides.keys()) {
            if (!modules.some((module) => module.id === id)) {
              throw new Error(
                `REST options reference an unconfigured module: ${id}`
              )
            }
          }
          const adapters = modules.map((module) =>
            createRestAdapter(module, overrides.get(module.id))
          )
          for (const adapter of adapters) mountFastify(app, adapter)

          if (scalar) {
            const { routePrefix, ...info } =
              scalar === true ? scalarOptionsSchema.parse({}) : scalar
            const document = createOpenApiDocument(adapters, info)
            const { default: scalarApiReference } =
              await import("@scalar/fastify-api-reference")
            app.register(scalarApiReference, {
              routePrefix,
              configuration: {
                content: () => document,
                pageTitle: document.info.title,
              },
            })
          }
          await app.ready()
        },
        start: () => app.listen({ host, port }),
        close: () => app.close(),
      }
    },
  }
}

export { fastify as fastifyFramework }

export function mountFastify(app: FastifyInstance, adapter: RestAdapter) {
  async function sendResponse(response: Response, reply: FastifyReply) {
    reply.code(response.status)
    response.headers.forEach((value, name) => reply.header(name, value))
    return reply.send(await response.text())
  }

  async function handler(request: FastifyRequest, reply: FastifyReply) {
    const response = await adapter.handle({
      method: request.method,
      url: request.url,
      body: request.body,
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
