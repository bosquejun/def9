import { defineEnv, envBoolean } from "@def9/core"
import { createLogger, type ModuleRunner } from "@def9/core/server"

import { transferOf } from "../transfers.ts"
import { createDispatcher, type RestRequest } from "./dispatch.ts"
import { logRestErrors, type RestErrorReporter } from "./errors.ts"
import { createRouteTable, createsRecord, itemSegment } from "./routes.ts"

/** Environment variables the REST adapter reads. Hosts include them in their own declaration. */
export const restEnv = defineEnv({
  DEF9_SECURE_COOKIES: envBoolean
    .optional()
    .describe(
      "Set false to let plain-HTTP requests use a non-Secure session cookie in local development. Defaults to true."
    ),
})

export type RestAdapterOptions = {
  /** Receives unexpected errors behind `500 INTERNAL` responses. Defaults to the module logger. */
  onError?: RestErrorReporter
  /**
   * Always sets the session cookie as `__Host-def9_session` with `Secure`,
   * even when the app sees plain HTTP behind a proxy. On by default, or set
   * by DEF9_SECURE_COOKIES. Turning it off lets plain-HTTP requests use
   * `def9_session` without `Secure`, for local development in browsers that
   * refuse secure cookies on http://localhost. HTTPS requests stay secure.
   */
  secureCookies?: boolean
  /**
   * Other origins whose pages may send writes. Without one, a write that a
   * browser sends for another origin gets `403 ORIGIN_NOT_ALLOWED`.
   */
  allowedOrigins?: readonly string[]
}

/**
 * Serves a module's operations over REST. Unexpected errors become
 * `500 INTERNAL` responses and go to `onError` or the module logger.
 */
export function createRestAdapter(
  runner: ModuleRunner,
  {
    onError,
    secureCookies = restEnv.values().DEF9_SECURE_COOKIES ?? true,
    allowedOrigins = [],
  }: RestAdapterOptions = {}
) {
  const table = createRouteTable(runner)
  const { operations, scopes } = table
  const logger = runner.logger ?? createLogger().child({ moduleId: runner.id })
  const dispatch = createDispatcher(runner, table, {
    logger,
    reportError: onError ?? logRestErrors(logger),
    secureCookies,
    allowedOrigins,
  })

  return {
    /** The routes to mount, by URL prefix. The module's own prefix comes first. */
    scopes,
    bodyKind(method: string, pathname: string) {
      const name = table.match(pathname).methods?.get(method)
      const definition = name && runner.operationDefinition(name)
      if (definition && transferOf(definition.input)) return "stream"
      if (definition && "webhook" in definition && definition.webhook)
        return "text"
      return "json"
    },
    *describeRoutes() {
      for (const [pathname, methods] of operations) {
        for (const [method, name] of methods) {
          const definition = runner.operationDefinition(name)
          const item = pathname.endsWith(itemSegment)
          if (definition) {
            yield {
              moduleId: runner.id,
              feature: runner.operationFeature(name),
              name,
              pathname: item
                ? `${pathname.slice(0, -itemSegment.length)}/{id}`
                : pathname,
              method,
              definition,
              transfer: transferOf(definition.input),
              errors: definition.errors?.length
                ? runner.operationErrors(name)
                : undefined,
              rateLimited:
                runner.operationRateLimit(name) !== undefined ||
                definition.errors?.includes("RATE_LIMITED") === true,
              canForbid: runner.operationCanForbid(name),
              // Only an app with a tenant provider asks callers to name one.
              tenant: runner.tenantEnabled
                ? runner.operationTenant(name)
                : undefined,
              // Whether the module asks the app for something.
              gaps: runner.hasGaps,
              // Whether an installed extension runs before the operation.
              extended: runner.operationExtended(name),
              item,
              created: createsRecord(table, pathname, method),
            }
          }
        }
      }
    },
    async handle(request: RestRequest): Promise<Response> {
      const response = await dispatch(request)
      if (runner.authEnabled && !response.headers.has("cache-control"))
        response.headers.set("cache-control", "no-store")
      return response
    },
  }
}

export type RestAdapter = ReturnType<typeof createRestAdapter>
