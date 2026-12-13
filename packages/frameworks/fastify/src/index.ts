import {
  createRestAdapter,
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

const fastifyOptionsSchema = z.strictObject({
  host: z.string().min(1).default("127.0.0.1"),
  port: z.int().min(0).max(65535).default(39490),
  rest: z.record(z.string(), restOptionsSchema).default({}),
})

export function fastify(
  options: z.input<typeof fastifyOptionsSchema> = {}
): FrameworkProvider {
  const { host, port, rest } = fastifyOptionsSchema.parse(options)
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
          for (const module of modules) {
            mountFastify(
              app,
              createRestAdapter(module, overrides.get(module.id))
            )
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
  async function handler(request: FastifyRequest, reply: FastifyReply) {
    const response = await adapter.handle(request)
    reply.code(response.status)
    response.headers.forEach((value, name) => reply.header(name, value))
    return reply.send(await response.text())
  }

  for (const { prefix, routes } of adapter.scopes) {
    if (!routes.length) continue
    app.register(
      async (scope) => {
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
