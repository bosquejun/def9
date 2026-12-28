import { defineEnv, envInt } from "@def9/core"
import type { FrameworkProvider } from "@def9/core/adapters"
import { createLogger } from "@def9/core/server"
import {
  createHealthHandler,
  createOpenApiDocument,
  createRestAdapter,
  healthPath,
  restEnv,
  type RestErrorReporter,
} from "@def9/http"
import Fastify, { LogController } from "fastify"
import { z } from "zod"

import { mountPublicFiles } from "./public-files.ts"
import { mountAdmin } from "./admin.ts"
import { createHostShutdown, requestTimeoutOptions } from "./connections.ts"
import {
  sendClientError,
  sendError,
  sendHostError,
  sendResponse,
} from "./errors.ts"
import { mountFastify } from "./mount.ts"
import { toFastifyLogger } from "./logger.ts"
import { protectFastify } from "./protection.ts"
import { referenceAppearance } from "./reference/index.ts"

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

const maxShutdownSeconds = 600

/** Environment variables the Fastify host reads, including the REST adapter's. */
export const fastifyEnv = defineEnv({
  ...restEnv.schema.shape,
  DEF9_HOST: z
    .string()
    .min(1)
    .optional()
    .describe("Address to listen on. Defaults to 127.0.0.1."),
  DEF9_PORT: envInt({ min: 0, max: 65535 })
    .optional()
    .describe("Port to listen on. Defaults to 39490."),
  DEF9_SHUTDOWN_TIMEOUT_SECONDS: envInt({ min: 0, max: maxShutdownSeconds })
    .optional()
    .describe(
      "Seconds that requests in progress get to finish when the app stops. Defaults to 8."
    ),
  DEF9_TRUST_PROXY: z
    .string()
    .min(1)
    .transform((value) =>
      value === "true" || value === "false" ? value === "true" : value
    )
    .optional()
    .describe(
      "Addresses of the proxies in front of the app, separated by commas, so rate limits see the caller's IP. Defaults to false."
    ),
})

const fastifyOptionsSchema = z.strictObject({
  host: z
    .string()
    .min(1)
    .default(() => fastifyEnv.values().DEF9_HOST ?? "127.0.0.1")
    .describe("Address to listen on. Defaults to DEF9_HOST, else 127.0.0.1."),
  port: z
    .int()
    .min(0)
    .max(65535)
    .default(() => fastifyEnv.values().DEF9_PORT ?? 39490)
    .describe("Port to listen on. Defaults to DEF9_PORT, else 39490."),
  shutdownTimeoutSeconds: z
    .int()
    .min(0)
    .max(maxShutdownSeconds)
    .default(() => fastifyEnv.values().DEF9_SHUTDOWN_TIMEOUT_SECONDS ?? 8)
    .describe(
      "Seconds that requests in progress get to finish when the app stops, before their connections are cut. Keep it below the time your platform waits before killing the process, which is 10 seconds for Docker. Defaults to DEF9_SHUTDOWN_TIMEOUT_SECONDS, else 8."
    ),
  secureCookies: z
    .boolean()
    .optional()
    .describe(
      "Always sets the __Host- session cookie with Secure. On by default, or set by DEF9_SECURE_COOKIES. Turn off only for plain-HTTP development in browsers that refuse secure cookies on localhost."
    ),
  trustProxy: z
    .union([z.boolean(), z.string().min(1), z.array(z.string().min(1))])
    .default(() => fastifyEnv.values().DEF9_TRUST_PROXY ?? false)
    .describe(
      "Addresses or CIDR ranges of the proxies in front of the app, whose X-Forwarded-* headers to believe, so rate limits see the caller's IP. true believes any sender, which lets callers fake their IP. Defaults to DEF9_TRUST_PROXY, else false."
    ),
  scalar: z.union([z.boolean(), scalarOptionsSchema]).default(false),
  onError: z
    .custom<RestErrorReporter>((value) => typeof value === "function")
    .optional()
    .describe(
      "Receives unexpected errors behind 500 INTERNAL responses, with their request ID. Defaults to the module logger."
    ),
})

export function fastify(
  options: z.input<typeof fastifyOptionsSchema> = {}
): FrameworkProvider {
  const {
    host,
    port,
    scalar,
    onError,
    secureCookies,
    trustProxy,
    shutdownTimeoutSeconds,
  } = fastifyOptionsSchema.parse(options)

  return {
    env: fastifyEnv,
    create(
      {
        logger,
        allowedOrigins = [],
        cors,
        checkHealth = async () => {},
        admin,
        publicFiles = [],
      } = {
        logger: createLogger(),
      }
    ) {
      const reference =
        scalar === true ? scalarOptionsSchema.parse({}) : scalar || undefined
      const app = Fastify({
        loggerInstance: toFastifyLogger(logger.child({ framework: "fastify" })),
        logController: new LogController({ disableRequestLogging: true }),
        trustProxy,
        ...requestTimeoutOptions(),
        // Requests that arrive on open connections during a shutdown are
        // answered as usual, and their connections close afterwards.
        return503OnClosing: false,
        clientErrorHandler: sendClientError,
        // Fastify answers a malformed URL before any hook runs.
        frameworkErrors(error, request, reply) {
          reply.headers(protect(request).headers)
          void sendHostError(error, request, reply)
        },
      })
      const protect = protectFastify(app, {
        listenHost: trustProxy === false ? host : undefined,
        allowedOrigins,
        cors,
        docsPrefix: reference?.routePrefix.replace(/\/$/, ""),
      })
      const close = createHostShutdown(app, {
        logger,
        timeoutMs: shutdownTimeoutSeconds * 1000,
      })
      const answerHealth = createHealthHandler({ check: checkHealth, logger })
      app.all(healthPath, async (request, reply) =>
        sendResponse(await answerHealth(request.method), reply)
      )
      app.setErrorHandler(sendHostError)
      app.setNotFoundHandler((request, reply) =>
        sendError(request, reply, 404, "NOT_FOUND", "Route not found")
      )
      return {
        async mount(modules) {
          const adapters = modules.map((runner) =>
            createRestAdapter(runner, {
              onError,
              secureCookies,
              allowedOrigins,
            })
          )
          const owners = new Map<string, string>()
          for (const [index, adapter] of adapters.entries()) {
            const { id } = modules[index]
            for (const { prefix, routes } of adapter.scopes) {
              if (!routes.length) continue
              const owner = owners.get(prefix)
              if (owner) {
                throw new Error(
                  `Modules ${owner} and ${id} both serve ${prefix}. Set api.baseSegment in one of their contracts.`
                )
              }
              owners.set(prefix, id)
            }
          }
          for (const adapter of adapters) mountFastify(app, adapter)
          mountPublicFiles(app, publicFiles)
          if (admin) mountAdmin(app, admin)

          if (reference) {
            const { routePrefix, ...info } = reference
            const document = createOpenApiDocument(adapters, {
              ...info,
              health: true,
            })
            const { default: scalarApiReference } =
              await import("@scalar/fastify-api-reference")
            app.register(scalarApiReference, {
              routePrefix,
              configuration: {
                content: () => document,
                pageTitle: document.info.title,
                ...(await referenceAppearance()),
              },
            })
          }
          await app.ready()
        },
        start: () => app.listen({ host, port }),
        close,
      }
    },
  }
}
