import { defineEnv, envBoolean } from "def9"
import { createLogger, type ModuleRunner } from "def9/server"

import { createDispatcher, type RestRequest } from "./dispatch.ts"
import { logRestErrors, type RestErrorReporter } from "./errors.ts"
import { createRouteTable } from "./routes.ts"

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
  }: RestAdapterOptions = {}
) {
  const { prefix, itemPath, operations, routes } = createRouteTable(runner)
  const logger = runner.logger ?? createLogger().child({ moduleId: runner.id })
  const dispatch = createDispatcher(
    runner,
    { prefix, itemPath, operations },
    { logger, reportError: onError ?? logRestErrors(logger), secureCookies }
  )

  return {
    prefix,
    routes,
    scopes: [{ prefix, routes }],
    *describeRoutes() {
      for (const [pathname, methods] of operations) {
        for (const [method, name] of methods) {
          const definition = runner.operationDefinition(name)
          if (definition) {
            yield {
              moduleId: runner.id,
              name,
              pathname: pathname === itemPath ? `${prefix}/{id}` : pathname,
              method,
              definition,
              errors: definition.errors?.length
                ? runner.operationErrors(name)
                : undefined,
              item: pathname === itemPath,
              created: pathname === prefix && method === "POST",
            }
          }
        }
      }
    },
    async handle(request: RestRequest): Promise<Response> {
      const response = await dispatch(request)
      if (runner.authEnabled) response.headers.set("cache-control", "no-store")
      return response
    },
  }
}

export type RestAdapter = ReturnType<typeof createRestAdapter>
