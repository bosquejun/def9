import { createId } from "def9"
import type { ModuleRunner } from "def9/server"
import { z } from "zod"

export const requestEnvelopeSchema = z.strictObject({
  method: z.string().min(1),
  pathname: z.string(),
  input: z.json(),
})

const paginationMetaSchema = z.strictObject({
  nextCursor: z.string().nullable(),
  hasMore: z.boolean(),
  total: z.int().nonnegative().optional(),
})

export const successEnvelopeSchema = z.strictObject({
  data: z.unknown().nonoptional(),
  meta: paginationMetaSchema.optional(),
})

export const errorEnvelopeSchema = z.strictObject({
  error: z.strictObject({
    code: z.string().min(1),
    message: z.string(),
    details: z.unknown().optional(),
    requestId: z.string().min(1),
  }),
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
const pathSegmentSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const restOptionsSchema = z.strictObject({
  operationPaths: z
    .record(
      z.string(),
      z
        .string()
        .refine(
          (path) =>
            path
              .split("/")
              .every((segment) => pathSegmentSchema.safeParse(segment).success),
          "Expected a relative path with lowercase, hyphenated segments"
        )
    )
    .optional(),
})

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

export function successResponse(data: unknown, meta?: SuccessEnvelope["meta"]) {
  const envelope = successEnvelopeSchema.parse({ data, meta })
  return Response.json(envelope)
}

export function errorResponse(
  status: number,
  code: ErrorEnvelope["error"]["code"],
  message: ErrorEnvelope["error"]["message"],
  details?: ErrorEnvelope["error"]["details"]
) {
  const requestId = createId("req")
  const envelope = errorEnvelopeSchema.parse({
    error: { code, message, details, requestId },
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

export function createRestAdapter(
  runner: ModuleRunner,
  options: z.input<typeof restOptionsSchema> = {}
) {
  pathSegmentSchema.parse(runner.id)
  const prefix = `/api/${pathSegmentSchema.parse(runner.collectionName)}`
  const { operationPaths = {} } = restOptionsSchema.parse(options)
  const overrides = new Map(Object.entries(operationPaths))
  for (const name of overrides.keys()) {
    if (!runner.operationNames.includes(name)) {
      throw new Error(`Unknown REST operation: ${runner.id}.${name}`)
    }
  }
  const operations = new Map<string, string>()
  type Route = { method: "GET"; path: string }
  const routes: Route[] = []
  const scopes = new Map([[prefix, routes]])
  for (const name of runner.operationNames) {
    const singleton = runner.operationSingleton(name)
    const routePrefix = singleton
      ? `/api/${pathSegmentSchema.parse(runner.singularName)}`
      : prefix
    const override = overrides.get(name)
    const atRoot =
      override === undefined &&
      (singleton || runner.operationCollection(name) !== undefined)
    const path = atRoot ? "/" : `/${override ?? generatedOperationPath(name)}`
    const pathname = atRoot ? routePrefix : `${routePrefix}${path}`
    if (operations.has(pathname)) {
      throw new Error(`Duplicate REST route: GET ${pathname}`)
    }
    operations.set(pathname, name)
    const route = { method: "GET" as const, path }
    const scoped = scopes.get(routePrefix)
    if (scoped) scoped.push(route)
    else scopes.set(routePrefix, [route])
  }

  return {
    prefix,
    routes,
    scopes: Array.from(scopes, ([prefix, routes]) => ({ prefix, routes })),
    async handle(request: Pick<Request, "method" | "url">): Promise<Response> {
      try {
        const envelope = readQueryRequest(request)
        const name = operations.get(envelope.pathname)
        if (name === undefined) {
          return errorResponse(404, "NOT_FOUND", "Operation not found")
        }
        if (envelope.method !== "GET") {
          const response = errorResponse(
            405,
            "METHOD_NOT_ALLOWED",
            "Method not allowed"
          )
          response.headers.set("allow", "GET")
          return response
        }

        const result = await runner.invoke(name, envelope.input)
        switch (result.kind) {
          case "not_found":
            return errorResponse(404, "NOT_FOUND", "Operation not found")
          case "invalid_input":
            return errorResponse(400, "VALIDATION_FAILED", "Invalid input", {
              issues: result.issues.map(({ code, path, message }) => ({
                code,
                path,
                message,
              })),
            })
          case "success":
            return successResponse(result.data)
        }
      } catch {
        return errorResponse(500, "INTERNAL", "Internal server error")
      }
    },
  }
}

export type RestAdapter = ReturnType<typeof createRestAdapter>
