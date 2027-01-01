import { z } from "zod"

import { errorEnvelopeSchema, successEnvelopeSchema } from "../envelopes.ts"
import { healthPath, healthSchema } from "../health.ts"
import type { RestAdapter } from "../rest/adapter.ts"
import { statusByErrorKind } from "../rest/error-status.ts"
import {
  jsonContent,
  objectShape,
  rebaseReferences,
  type JsonSchema,
} from "./json-schema.ts"
import { describeParameters, mutationTraits } from "./parameters.ts"
import { accessBadge, accessBadges, operationTitle, titleCase } from "./text.ts"
import {
  idempotencyErrors,
  outcomeDetailsSchema,
  tenantErrors,
} from "@def9/core/adapters"

const openApiInfoSchema = z.strictObject({
  title: z.string().min(1).default("Def9 API"),
  version: z.string().min(1).default("1.0.0"),
})
const openApiOptionsSchema = openApiInfoSchema.extend({
  health: z
    .boolean()
    .default(false)
    .describe("Documents the health route, for hosts that serve it."),
})

function errorResponse(
  status: number,
  description: string,
  schema: JsonSchema
) {
  return {
    description,
    headers: {
      "x-request-id": { schema: { type: "string" } },
      ...(status === 429
        ? {
            "retry-after": {
              description: "Seconds until another request is allowed.",
              schema: { type: "integer" },
            },
          }
        : {}),
    },
    content: jsonContent(schema),
  }
}

const validationDetailsSchema = z.object({
  issues: z.array(
    z.object({
      code: z.string(),
      path: z.array(z.union([z.string(), z.number()])),
      message: z.string(),
    })
  ),
})

/** Documents the routes and envelopes of the mounted REST adapters. */
export function createOpenApiDocument(
  adapters: readonly RestAdapter[],
  options: z.input<typeof openApiOptionsSchema> = {}
) {
  const { health, ...info } = openApiOptionsSchema.parse(options)
  const schemas: Record<string, JsonSchema> = {}

  function addSchema(name: string, source: z.ZodType, io: "input" | "output") {
    const { $schema, ...schema } = z.toJSONSchema(source, {
      io,
      unrepresentable: "any",
    })
    const shape = objectShape(schema)
    const ref = `#/components/schemas/${name}`
    rebaseReferences(schema, ref)
    schemas[name] = schema
    return { shape, $ref: ref }
  }

  function describeError(
    prefix: string,
    code: string,
    status: number,
    message: string,
    details?: z.ZodType
  ) {
    const { $ref } = addSchema(
      `${prefix}.${code}`,
      errorEnvelopeSchema.extend({
        error: errorEnvelopeSchema.shape.error.extend({
          code: z.literal(code),
          details: details ? z.nonoptional(details).nullable() : z.null(),
        }),
      }),
      "output"
    )
    return { status, description: `${message} (${code})`, schema: { $ref } }
  }

  addSchema("ErrorEnvelope", errorEnvelopeSchema, "output")
  const invalidInput = describeError(
    "ErrorEnvelope",
    "VALIDATION_FAILED",
    400,
    "Invalid input",
    validationDetailsSchema
  )
  const invalidJson = describeError(
    "ErrorEnvelope",
    "INVALID_JSON",
    400,
    "Expected a valid JSON body"
  )
  const unauthenticated = describeError(
    "ErrorEnvelope",
    "UNAUTHENTICATED",
    401,
    "Authentication required"
  )
  const forbidden = describeError(
    "ErrorEnvelope",
    "FORBIDDEN",
    403,
    "Permission denied"
  )
  const tenantRequired = describeError(
    "ErrorEnvelope",
    tenantErrors.tenant_required.code,
    400,
    tenantErrors.tenant_required.message
  )
  const tenantNotFound = describeError(
    "ErrorEnvelope",
    tenantErrors.tenant_not_found.code,
    404,
    tenantErrors.tenant_not_found.message
  )
  const [keyInvalid, keyReused, inProgress] = (
    [
      "idempotency_key_invalid",
      "idempotency_key_reused",
      "request_in_progress",
    ] as const
  ).map((name) => {
    const { code, kind, message } = idempotencyErrors[name]
    return describeError(
      "ErrorEnvelope",
      code,
      statusByErrorKind[kind],
      message
    )
  })
  const outcomeUnknown = describeError(
    "ErrorEnvelope",
    idempotencyErrors.outcome_unknown.code,
    500,
    "The first request with this key stopped before it answered, so it may have taken effect",
    outcomeDetailsSchema
  )
  const originNotAllowed = describeError(
    "ErrorEnvelope",
    "ORIGIN_NOT_ALLOWED",
    403,
    "Writes from this origin are not allowed"
  )
  const tooLarge = describeError(
    "ErrorEnvelope",
    "PAYLOAD_TOO_LARGE",
    413,
    "The request body is too large"
  )
  const idTooLong = describeError(
    "ErrorEnvelope",
    "URI_TOO_LONG",
    414,
    "The ID in the URL is too long"
  )
  const unsupportedMedia = describeError(
    "ErrorEnvelope",
    "UNSUPPORTED_MEDIA_TYPE",
    415,
    "Unsupported media type"
  )
  const tooManyRequests = describeError(
    "ErrorEnvelope",
    "RATE_LIMITED",
    429,
    "Too many requests"
  )
  const internal = describeError(
    "ErrorEnvelope",
    "INTERNAL",
    500,
    "Internal server error"
  )
  const gapFailed = describeError(
    "ErrorEnvelope",
    "GAP_FAILED",
    500,
    "The app couldn't supply something the module asked for",
    z.object({
      gap: z
        .string()
        .describe(
          "What the module asked for, such as billing.resolveCustomer."
        ),
    })
  )
  const extensionFailed = describeError(
    "ErrorEnvelope",
    "EXTENSION_FAILED",
    500,
    "An extension the app configured failed",
    z.object({
      extension: z
        .string()
        .describe("What failed, such as plan-limits.memberLimit."),
    })
  )
  const extensionRefused = describeError(
    "ErrorEnvelope",
    "EXTENSION_REFUSED",
    403,
    "An extension of the app refused, and the message says why",
    z.object({
      extension: z
        .string()
        .describe("What refused, such as plan-limits.memberLimit."),
    })
  )

  const paths: Record<string, Record<string, object>> = {}
  const tags = new Map<
    string,
    { name: string; "x-displayName"?: string; parent?: string }
  >()

  /** Tags an operation by module, or by feature nested under the module's tag. */
  function addTag(moduleId: string, feature?: string) {
    const module = titleCase(moduleId)
    tags.set(module, { name: module })
    if (!feature) return module
    const title = titleCase(feature)
    // Tag names are unique across the document, so the module's name is part of it.
    const name = `${module}: ${title}`
    tags.set(name, { name, "x-displayName": title, parent: module })
    return name
  }

  for (const adapter of adapters) {
    const routes = [...adapter.describeRoutes()]
    // A feature with one operation sits directly under the module. Scalar only
    // lets readers collapse a module that has an operation of its own.
    const sections = new Set(
      routes
        .map(({ feature }) => feature)
        .filter((feature, index, all) => all.indexOf(feature) !== index)
    )
    for (const route of routes) {
      const {
        moduleId,
        feature,
        name,
        pathname,
        method,
        definition,
        errors,
        rateLimited,
        canForbid,
        gaps,
        extended,
        tenant,
        item,
        created,
        transfer,
      } = route
      const { idempotent, webhook } = mutationTraits(route)
      const operationId = `${moduleId}.${name}`
      const input = addSchema(
        `${operationId}.Input`,
        transfer ? z.object({}) : definition.input,
        "input"
      )
      const response =
        transfer === "download"
          ? undefined
          : addSchema(
              `${operationId}.Response`,
              successEnvelopeSchema.extend({
                data: z.nonoptional(definition.output),
                meta:
                  "paginate" in definition && definition.paginate
                    ? successEnvelopeSchema.shape.meta.unwrap()
                    : z.null(),
              }),
              "output"
            )
      const path = (paths[pathname] ??= {})
      const verb = method.toLowerCase()
      if (Object.hasOwn(path, verb)) {
        throw new Error(`Duplicate REST route: ${method} ${pathname}`)
      }

      const { shape } = input
      const { id: _, ...bodyProperties } = shape.properties ?? {}
      const parameters = describeParameters(route, shape)
      const bodyRequired = item
        ? shape.required?.filter((name) => name !== "id")
        : shape.required
      const tag = addTag(moduleId, sections.has(feature) ? feature : undefined)
      const operationErrors = [invalidInput, internal]
      if (method !== "GET") {
        operationErrors.push(originNotAllowed, tooLarge)
        if (!transfer) operationErrors.push(unsupportedMedia)
        if (!webhook && !transfer) operationErrors.push(invalidJson)
      }
      if (item) operationErrors.push(idTooLong)
      if (definition.auth !== "public") operationErrors.push(unauthenticated)
      if (canForbid) operationErrors.push(forbidden)
      if (tenant === "required") operationErrors.push(tenantRequired)
      if (tenant) operationErrors.push(tenantNotFound)
      if (rateLimited) operationErrors.push(tooManyRequests)
      if (idempotent) {
        operationErrors.push(keyInvalid, keyReused, inProgress, outcomeUnknown)
      }
      if (gaps) operationErrors.push(gapFailed)
      if (extended) operationErrors.push(extensionRefused, extensionFailed)
      for (const [code, error] of errors ?? []) {
        if (code === "RATE_LIMITED") continue
        operationErrors.push(
          describeError(
            `${operationId}.Error`,
            code,
            statusByErrorKind[error.kind],
            error.message,
            error.details
          )
        )
      }

      const errorsByStatus = new Map<number, typeof operationErrors>()
      for (const error of operationErrors) {
        const group = errorsByStatus.get(error.status)
        if (group) group.push(error)
        else errorsByStatus.set(error.status, [error])
      }
      const errorResponses = Object.fromEntries(
        [...errorsByStatus].map(([status, group]) => [
          status,
          errorResponse(
            status,
            group.map(({ description }) => description).join(" / "),
            group.length === 1
              ? group[0].schema
              : { anyOf: group.map(({ schema }) => schema) }
          ),
        ])
      )
      path[verb] = {
        operationId,
        tags: [tag],
        summary: definition.label ?? operationTitle(name),
        description: definition.description,
        "x-badges": accessBadges(moduleId, definition.auth),
        ...(method === "GET" || parameters.length ? { parameters } : {}),
        ...(typeof transfer === "number"
          ? {
              requestBody: {
                description: `Up to ${transfer} bytes.`,
                content: { "application/octet-stream": {} },
              },
            }
          : {}),
        ...(webhook
          ? {
              requestBody: {
                required: true,
                description:
                  "The exact text the sender signed, usually an object in JSON.",
                content: jsonContent({}),
              },
            }
          : {}),
        ...(method !== "GET" &&
        !transfer &&
        !webhook &&
        (!item || Object.keys(bodyProperties).length > 0)
          ? {
              requestBody: {
                required:
                  (bodyRequired?.length ?? 0) > 0 ||
                  (shape.type !== undefined &&
                    (Array.isArray(shape.type)
                      ? !shape.type.includes("object")
                      : shape.type !== "object")),
                content: jsonContent(
                  item
                    ? {
                        ...shape,
                        properties: bodyProperties,
                        required: bodyRequired,
                      }
                    : { $ref: input.$ref }
                ),
              },
            }
          : {}),
        responses: {
          ...(response
            ? {
                [created ? 201 : 200]: {
                  description: "Successful operation",
                  headers: {
                    "x-request-id": { schema: { type: "string" } },
                    ...(created
                      ? { Location: { schema: { type: "string" } } }
                      : {}),
                    ...(idempotent
                      ? {
                          "Idempotent-Replayed": {
                            description:
                              "Set to true on the stored answer to an earlier request with the same key.",
                            schema: { type: "string", const: "true" },
                          },
                        }
                      : {}),
                  },
                  content: jsonContent({ $ref: response.$ref }),
                },
              }
            : {
                "2XX": { description: "File response", content: { "*/*": {} } },
              }),
          ...errorResponses,
        },
      }
    }
  }

  if (health) {
    const tag = "Health"
    tags.set(tag, { name: tag })
    const success = addSchema(
      "Health.Response",
      successEnvelopeSchema.extend({ data: healthSchema, meta: z.null() }),
      "output"
    )
    const unavailable = describeError(
      "ErrorEnvelope",
      "UNAVAILABLE",
      503,
      "The app can't serve requests right now"
    )
    paths[healthPath] = {
      get: {
        operationId: "health",
        tags: [tag],
        summary: "Check Health",
        description:
          "Whether the app can serve requests. For uptime monitors and load balancers. The reason it can't is only in the app's logs.",
        "x-badges": [accessBadge("health", "public")],
        responses: {
          200: {
            description: "The app can serve requests",
            headers: { "x-request-id": { schema: { type: "string" } } },
            content: jsonContent({ $ref: success.$ref }),
          },
          503: errorResponse(503, unavailable.description, unavailable.schema),
        },
      },
    }
  }

  return {
    openapi: "3.2.0",
    info,
    servers: [{ url: "/" }],
    tags: [...tags.values()],
    paths,
    components: { schemas },
  }
}
