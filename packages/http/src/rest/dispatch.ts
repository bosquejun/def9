import { sessionCookieHeader } from "def9/adapters"
import type { ModuleRunner } from "def9/server"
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
    reportError,
    secureCookies,
  }: { reportError: RestErrorReporter; secureCookies: boolean }
) {
  return async function dispatch(request: RestRequest): Promise<Response> {
    let operation: string | undefined
    try {
      const url = new URL(request.url, "http://localhost")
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
              return errorResponse(
                400,
                "VALIDATION_FAILED",
                "Invalid resource ID"
              )
            }
          }
        }
      }
      if (!methods) {
        return errorResponse(404, "NOT_FOUND", "Operation not found")
      }
      const name = methods.get(request.method)
      operation = name
      if (name === undefined) {
        const response = errorResponse(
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
        return errorResponse(400, "INVALID_JSON", "Expected a valid JSON body")
      }
      if (itemId !== undefined) {
        const fields = itemInputSchema.safeParse(input)
        if (!fields.success) {
          return errorResponse(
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
        return errorResponse(400, "INVALID_JSON", "Expected a valid JSON body")
      }
      const secure = secureCookies || url.protocol === "https:"
      const result = await runner.invoke(name, envelope.data.input, {
        credentials: {
          authorization: request.headers?.get("authorization") ?? undefined,
          cookie: request.headers?.get("cookie") ?? undefined,
          secure,
        },
      })
      switch (result.kind) {
        case "not_found":
          return errorResponse(404, "NOT_FOUND", "Operation not found")
        case "unauthenticated":
          return errorResponse(
            401,
            "UNAUTHENTICATED",
            "Authentication required"
          )
        case "forbidden":
          return errorResponse(403, "FORBIDDEN", "Permission denied")
        case "invalid_input":
          return errorResponse(400, "VALIDATION_FAILED", "Invalid input", {
            issues: result.issues.map(({ code, path, message }) => ({
              code,
              path,
              message,
            })),
          })
        case "operation_error":
          return errorResponse(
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
          return response
        }
      }
    } catch (error) {
      const response = errorResponse(500, "INTERNAL", "Internal server error")
      try {
        reportError(error, {
          requestId: response.headers.get("x-request-id") ?? "",
          moduleId: runner.id,
          operation,
          method: request.method,
          path: new URL(request.url, "http://localhost").pathname,
        })
      } catch {
        // A failing reporter must not change the response.
      }
      return response
    }
  }
}
