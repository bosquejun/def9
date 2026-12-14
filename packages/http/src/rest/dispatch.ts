import { createId } from "def9"
import { sessionCookieHeader } from "def9/adapters"
import type { Logger, ModuleRunner } from "def9/server"
import { z } from "zod"

import {
  errorResponse,
  requestEnvelopeSchema,
  successResponse,
} from "../envelopes.ts"
import { statusByErrorKind } from "./error-status.ts"
import type { RestErrorReporter } from "./errors.ts"
import type { RouteTable } from "./routes.ts"

const createdResourceSchema = z.object({
  id: z
    .string()
    .min(1)
    .refine((id) => id !== "." && id !== ".."),
})
const itemInputSchema = z.record(z.string(), z.json())

export type RestRequest = Pick<Request, "method" | "url"> & {
  body?: unknown
  headers?: Pick<Headers, "get">
  json?: Request["json"]
}

/** Resolves a request to an operation, invokes it, and returns the REST envelope. */
export function createDispatcher(
  runner: ModuleRunner,
  { prefix, itemPath, operations }: Omit<RouteTable, "routes">,
  {
    logger,
    reportError,
    secureCookies,
  }: { logger: Logger; reportError: RestErrorReporter; secureCookies: boolean }
) {
  return async function dispatch(request: RestRequest): Promise<Response> {
    const requestId = createId("req")
    const startedAt = performance.now()
    let operation: string | undefined
    let path = ""

    const complete = (response: Response) => {
      logger.info(
        `${request.method} ${path || "(invalid URL)"} ${response.status}`,
        {
          method: request.method,
          path,
          status: response.status,
          durationMs: Math.round(performance.now() - startedAt),
          operation,
          requestId,
        }
      )
      return response
    }
    const fail = (
      status: number,
      code: string,
      message: string,
      details?: unknown
    ) => complete(errorResponse(status, code, message, details, requestId))

    try {
      const url = new URL(request.url, "http://localhost")
      path = url.pathname
      let methods =
        url.pathname === itemPath ? undefined : operations.get(url.pathname)
      let itemId: string | undefined
      if (!methods && url.pathname.startsWith(`${prefix}/`)) {
        const segment = url.pathname.slice(prefix.length + 1)
        if (segment && !segment.includes("/")) {
          methods = operations.get(itemPath)
          if (methods) {
            try {
              itemId = decodeURIComponent(segment)
            } catch {
              return fail(
                400,
                "VALIDATION_FAILED",
                "Invalid resource ID"
              )
            }
          }
        }
      }
      if (!methods) {
        return fail(404, "NOT_FOUND", "Operation not found")
      }
      const name = methods.get(request.method)
      operation = name
      if (name === undefined) {
        const response = fail(
          405,
          "METHOD_NOT_ALLOWED",
          "Method not allowed"
        )
        response.headers.set("allow", [...methods.keys()].sort().join(", "))
        return response
      }

      let input: unknown
      try {
        if (request.method === "GET") {
          input = Object.fromEntries(url.searchParams)
        } else if (request.json) {
          input = request.body === null ? {} : await request.json()
        } else {
          input = request.body === undefined ? {} : request.body
        }
      } catch {
        return fail(400, "INVALID_JSON", "Expected a valid JSON body")
      }
      if (itemId !== undefined) {
        const fields = itemInputSchema.safeParse(input)
        if (!fields.success) {
          return fail(
            400,
            "VALIDATION_FAILED",
            "Expected an object input"
          )
        }
        input = { ...fields.data, id: itemId }
      }
      const envelope = requestEnvelopeSchema.safeParse({
        method: request.method,
        pathname: url.pathname,
        input,
      })
      if (!envelope.success) {
        return fail(400, "INVALID_JSON", "Expected a valid JSON body")
      }
      const secure = secureCookies || url.protocol === "https:"
      const result = await runner.invoke(
        name,
        envelope.data.input,
        {
          credentials: {
            authorization: request.headers?.get("authorization") ?? undefined,
            cookie: request.headers?.get("cookie") ?? undefined,
            secure,
          },
        },
        { requestId }
      )
      switch (result.kind) {
        case "not_found":
          return fail(404, "NOT_FOUND", "Operation not found")
        case "unauthenticated":
          return fail(
            401,
            "UNAUTHENTICATED",
            "Authentication required"
          )
        case "forbidden":
          return fail(403, "FORBIDDEN", "Permission denied")
        case "invalid_input":
          return fail(400, "VALIDATION_FAILED", "Invalid input", {
            issues: result.issues.map(({ code, path, message }) => ({
              code,
              path,
              message,
            })),
          })
        case "operation_error":
          return fail(
            statusByErrorKind[result.errorKind],
            result.code,
            result.message,
            result.details
          )
        case "success": {
          let response: Response
          if (url.pathname === prefix && request.method === "POST") {
            const { id } = createdResourceSchema.parse(result.data)
            response = successResponse(result.data, result.meta, {
              status: 201,
              headers: { location: `${prefix}/${encodeURIComponent(id)}` },
            })
          } else {
            response = successResponse(result.data, result.meta)
          }
          if (result.session !== undefined) {
            response.headers.append(
              "set-cookie",
              sessionCookieHeader(result.session, secure)
            )
          }
          return complete(response)
        }
      }
    } catch (error) {
      try {
        reportError(error, {
          requestId,
          moduleId: runner.id,
          operation,
          method: request.method,
          path,
        })
      } catch {
        // A failing reporter must not change the response.
      }
      return fail(500, "INTERNAL", "Internal server error")
    }
  }
}
