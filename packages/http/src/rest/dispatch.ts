import { createId } from "@def9/core"
import {
  idempotencyErrors,
  idempotencyHeader,
  sessionCookieHeader,
  tenantErrors,
  tenantHeader,
} from "@def9/core/adapters"
import type { Logger, ModuleRunner } from "@def9/core/server"
import { z } from "zod"

import {
  errorResponse,
  requestEnvelopeSchema,
  successResponse,
} from "../envelopes.ts"
import { transferOf, responseOutput } from "../transfers.ts"
import { statusByErrorKind } from "./error-status.ts"
import type { RestErrorReporter } from "./errors.ts"
import { isAllowedOrigin } from "./origin.ts"
import { createQueryReader } from "./query.ts"
import { createsRecord, type RouteTable } from "./routes.ts"
import { transferRequest, PayloadTooLarge } from "./stream.ts"

const createdResourceSchema = z.object({
  id: z
    .string()
    .min(1)
    .refine((id) => id !== "." && id !== ".."),
})

export type RestRequest = Pick<Request, "method" | "url"> & {
  body?: unknown
  raw?: Pick<Request, "body" | "headers" | "signal">
  headers?: Pick<Headers, "get">
  /** IP address of the caller, for rate limits. Hosts take it from the connection or a trusted proxy. */
  ip?: string
  json?: Request["json"]
  text?: Request["text"]
}

/** What a webhook's handler gets: the exact text of the body, and the headers it named. */
async function readWebhook(request: RestRequest, names: readonly string[]) {
  const body = request.text ? await request.text() : (request.body ?? "")
  if (typeof body !== "string") {
    throw new Error("A host must pass the body of a webhook as text")
  }
  return {
    body,
    headers: Object.fromEntries(
      names.flatMap((name) => {
        const value = request.headers?.get(name)
        return typeof value === "string" ? [[name, value]] : []
      })
    ),
  }
}

/** Resolves a request to an operation, invokes it, and returns the REST envelope. */
export function createDispatcher(
  runner: ModuleRunner,
  table: RouteTable,
  {
    logger,
    reportError,
    secureCookies,
    allowedOrigins,
  }: {
    logger: Logger
    reportError: RestErrorReporter
    secureCookies: boolean
    allowedOrigins: readonly string[]
  }
) {
  const queryReaders = new Map<string, ReturnType<typeof createQueryReader>>()
  for (const [name, { method, item }] of table.byOperation) {
    const definition = runner.operationDefinition(name)
    if (method !== "GET" || !definition || transferOf(definition.input))
      continue
    queryReaders.set(
      name,
      createQueryReader(`${runner.id}.${name}`, definition.input, item)
    )
  }
  return async function dispatch(request: RestRequest): Promise<Response> {
    const requestId = createId("req")
    const startedAt = performance.now()
    let operation: string | undefined
    let path = ""
    let replayed: true | undefined

    const complete = (response: Response) => {
      response.headers.set("x-request-id", requestId)
      if (replayed) response.headers.set("idempotent-replayed", "true")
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
    const report = (error: unknown) => {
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
    }

    try {
      if (!URL.canParse(request.url, "http://localhost")) {
        return fail(400, "INVALID_URL", "The URL is malformed")
      }
      const url = new URL(request.url, "http://localhost")
      path = url.pathname
      const { methods, segment } = table.match(path)
      let itemId: string | undefined
      if (methods && segment) {
        try {
          itemId = decodeURIComponent(segment)
        } catch {
          return fail(400, "VALIDATION_FAILED", "Invalid resource ID")
        }
      }
      if (!methods) {
        return fail(404, "NOT_FOUND", "Operation not found")
      }
      const name = methods.get(request.method)
      operation = name
      if (name === undefined) {
        const response = fail(405, "METHOD_NOT_ALLOWED", "Method not allowed")
        response.headers.set("allow", [...methods.keys()].sort().join(", "))
        return response
      }
      if (
        request.method !== "GET" &&
        !isAllowedOrigin(request, url, allowedOrigins)
      ) {
        return fail(
          403,
          "ORIGIN_NOT_ALLOWED",
          "This origin can't send writes. Add it to security.allowedOrigins to allow it."
        )
      }

      const definition = runner.operationDefinition(name)
      const webhook =
        definition && "webhook" in definition ? definition.webhook : undefined
      const transfer = definition && transferOf(definition.input)
      let fields: unknown
      if (transfer) {
        const raw = request instanceof Request ? request : request.raw
        if (!raw) throw new Error("File transfers require an unparsed request")
        fields = {
          request: transferRequest(url, request.method, raw, transfer),
        }
      } else {
        let input: unknown
        try {
          if (webhook) {
            input = await readWebhook(request, webhook.headers)
          } else if (request.method === "GET") {
            input = queryReaders.get(name)?.(url.searchParams) ?? {}
          } else if (request.json) {
            input = request.body === null ? {} : await request.json()
          } else {
            input = request.body === undefined ? {} : request.body
          }
        } catch {
          return fail(400, "INVALID_JSON", "Expected a valid JSON body")
        }
        const envelope = requestEnvelopeSchema.safeParse({
          method: request.method,
          pathname: url.pathname,
          input,
        })
        if (!envelope.success) {
          return fail(400, "INVALID_JSON", "Expected a valid JSON body")
        }
        fields = envelope.data.input
      }
      if (itemId !== undefined) {
        if (
          fields === null ||
          typeof fields !== "object" ||
          Array.isArray(fields)
        ) {
          return fail(400, "VALIDATION_FAILED", "Expected an object input")
        }
        fields = { ...fields, id: itemId }
      }
      const secure = secureCookies || url.protocol === "https:"
      const result = await runner.invoke(
        name,
        fields,
        {
          credentials: {
            authorization: request.headers?.get("authorization") ?? undefined,
            cookie: request.headers?.get("cookie") ?? undefined,
            secure,
            ip: request.ip,
            userAgent: request.headers?.get("user-agent")?.slice(0, 512),
            tenant: request.headers?.get(tenantHeader) ?? undefined,
          },
        },
        {
          requestId,
          idempotencyKey: request.headers?.get(idempotencyHeader) ?? undefined,
        }
      )
      replayed = result.replayed
      switch (result.kind) {
        case "not_found":
          return fail(404, "NOT_FOUND", "Operation not found")
        case "unauthenticated":
          return fail(401, "UNAUTHENTICATED", "Authentication required")
        case "forbidden":
          return fail(403, "FORBIDDEN", "Permission denied")
        case "tenant_required":
        case "tenant_not_found": {
          const { code, kind, message } = tenantErrors[result.kind]
          return fail(statusByErrorKind[kind], code, message)
        }
        case "idempotency_not_supported":
        case "idempotency_key_invalid":
        case "idempotency_key_reused":
        case "request_in_progress": {
          const { code, kind, message } = idempotencyErrors[result.kind]
          const response = fail(statusByErrorKind[kind], code, message)
          if (result.kind === "request_in_progress") {
            response.headers.set("retry-after", "1")
          }
          return response
        }
        case "outcome_unknown": {
          if (result.cause !== undefined) report(result.cause)
          const { code, message } = idempotencyErrors.outcome_unknown
          return fail(500, code, message, { saved: result.saved })
        }
        case "rate_limited": {
          const response = fail(
            429,
            "RATE_LIMITED",
            "Too many requests. Try again later."
          )
          const seconds = Math.max(Math.ceil(result.retryAfterMs / 1000), 1)
          response.headers.set("retry-after", String(seconds))
          return response
        }
        case "invalid_input":
          return fail(400, "VALIDATION_FAILED", "Invalid input", {
            issues: result.issues.map(({ code, path, message }) => ({
              code,
              path,
              message,
            })),
          })
        case "gap_failed":
          return fail(
            500,
            "GAP_FAILED",
            "The app couldn't supply something the module asked for",
            { gap: result.gap }
          )
        case "extension_failed":
          return fail(
            500,
            "EXTENSION_FAILED",
            "An extension the app configured failed",
            { extension: result.extension }
          )
        case "extension_refused":
          return fail(403, "EXTENSION_REFUSED", result.reason, {
            extension: result.extension,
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
          if (transfer === "download") {
            const { response: file } = responseOutput().parse(result.data)
            response = new Response(file.body, file)
          } else if (createsRecord(table, url.pathname, request.method)) {
            const { id } = createdResourceSchema.parse(result.data)
            response = successResponse(result.data, result.meta, {
              status: 201,
              headers: {
                location: `${url.pathname}/${encodeURIComponent(id)}`,
              },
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
      if (error instanceof PayloadTooLarge)
        return fail(413, "PAYLOAD_TOO_LARGE", "The request body is too large")
      report(error)
      return fail(500, "INTERNAL", "Internal server error")
    }
  }
}
