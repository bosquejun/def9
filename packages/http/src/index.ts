import { createId, paginationMetaSchema } from "def9"
import type { ModuleRunner } from "def9/server"
import { z } from "zod"

import { statusByErrorKind } from "./error-status.js"

export { createOpenApiDocument } from "./openapi.js"

export const requestEnvelopeSchema = z.strictObject({
  method: z.string().min(1),
  pathname: z.string(),
  input: z.json(),
})

const successMetaSchema = z.strictObject({
  pagination: paginationMetaSchema,
})

export const successEnvelopeSchema = z.strictObject({
  data: z.unknown().nonoptional(),
  error: z.null(),
  meta: successMetaSchema.nullable(),
})

export const errorEnvelopeSchema = z.strictObject({
  data: z.null(),
  error: z.strictObject({
    code: z.string().min(1),
    message: z.string(),
    details: z.unknown().nonoptional(),
    requestId: z.string().min(1),
  }),
  meta: z.null(),
})

export const responseEnvelopeSchema = z.union([
  successEnvelopeSchema,
  errorEnvelopeSchema,
])

export type RequestEnvelope = z.infer<typeof requestEnvelopeSchema>
export type ResponseEnvelope = z.infer<typeof responseEnvelopeSchema>
export type SuccessEnvelope = z.infer<typeof successEnvelopeSchema>
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>

const errorStatusSchema = z.int().min(400).max(599)
const apiPrefix = "/api/v1"
const pathSegmentSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const createdResourceSchema = z.object({
  id: z
    .string()
    .min(1)
    .refine((id) => id !== "." && id !== ".."),
})
const itemInputSchema = z.record(z.string(), z.json())
export function readQueryRequest(
  request: Pick<Request, "method" | "url">
): RequestEnvelope {
  const url = new URL(request.url, "http://localhost")
  return requestEnvelopeSchema.parse({
    method: request.method,
    pathname: url.pathname,
    input: Object.fromEntries(url.searchParams),
  })
}

export function successResponse(
  data: unknown,
  meta: SuccessEnvelope["meta"] = null,
  init?: ResponseInit
) {
  const envelope = successEnvelopeSchema.parse({ data, error: null, meta })
  return Response.json(envelope, init)
}

export function errorResponse(
  status: number,
  code: ErrorEnvelope["error"]["code"],
  message: ErrorEnvelope["error"]["message"],
  details?: ErrorEnvelope["error"]["details"]
) {
  const requestId = createId("req")
  const envelope = errorEnvelopeSchema.parse({
    data: null,
    error: { code, message, details: details ?? null, requestId },
    meta: null,
  })
  return Response.json(envelope, {
    status: errorStatusSchema.parse(status),
    headers: { "x-request-id": requestId },
  })
}

function generatedOperationPath(name: string) {
  return pathSegmentSchema.parse(
    name
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .replaceAll("_", "-")
      .toLowerCase()
  )
}

type RestRequest = Pick<Request, "method" | "url"> & {
  body?: unknown
  headers?: Pick<Headers, "get">
  json?: Request["json"]
}

export function createRestAdapter(runner: ModuleRunner) {
  pathSegmentSchema.parse(runner.id)
  const segment = runner.apiBaseSegment ?? runner.collectionName
  const prefix = `${apiPrefix}/${pathSegmentSchema.parse(segment)}`
  type Method = ReturnType<ModuleRunner["operationMethod"]>
  const operations = new Map<string, Map<string, string>>()
  type Route = { method: Method; path: string }
  const routes: Route[] = []
  for (const name of runner.operationNames) {
    const method = runner.operationMethod(name)
    const declaredPath = runner.operationDefinition(name)?.path
    const path =
      declaredPath === "/{id}"
        ? "/:id"
        : (declaredPath ?? `/${generatedOperationPath(name)}`)
    const pathname = path === "/" ? prefix : `${prefix}${path}`
    const methods = operations.get(pathname) ?? new Map<string, string>()
    if (methods.has(method)) {
      throw new Error(`Duplicate REST route: ${method} ${pathname}`)
    }
    methods.set(method, name)
    operations.set(pathname, methods)
    routes.push({ method, path })
  }
  const itemPath = `${prefix}/:id`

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
          return errorResponse(
            400,
            "INVALID_JSON",
            "Expected a valid JSON body"
          )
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
          return errorResponse(
            400,
            "INVALID_JSON",
            "Expected a valid JSON body"
          )
        }
        const result = await runner.invoke(name, envelope.data.input, {
          credentials: {
            authorization: request.headers?.get("authorization") ?? undefined,
            cookie: request.headers?.get("cookie") ?? undefined,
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
            if (url.pathname === prefix && request.method === "POST") {
              const { id } = createdResourceSchema.parse(result.data)
              return successResponse(result.data, result.meta, {
                status: 201,
                headers: { location: `${prefix}/${encodeURIComponent(id)}` },
              })
            }
            return successResponse(result.data, result.meta)
          }
        }
      } catch {
        return errorResponse(500, "INTERNAL", "Internal server error")
      }
    },
  }
}

export type RestAdapter = ReturnType<typeof createRestAdapter>
