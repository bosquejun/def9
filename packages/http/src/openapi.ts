import { z } from "zod"

import { statusByErrorKind } from "./error-status.js"
import {
  errorEnvelopeSchema,
  successEnvelopeSchema,
  type RestAdapter,
} from "./index.js"

type JsonSchema = z.core.JSONSchema.BaseSchema

const openApiInfoSchema = z.strictObject({
  title: z.string().min(1).default("Def9 API"),
  version: z.string().min(1).default("1.0.0"),
})

function titleCase(name: string) {
  return (
    name
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[-_]+/g, " ")
      .trim()
      .replace(/\b[a-z]/g, (letter) => letter.toUpperCase()) || name
  )
}

function jsonContent(schema: JsonSchema) {
  return { "application/json": { schema } }
}

function errorResponse(description: string, schema: JsonSchema) {
  return {
    description,
    headers: { "x-request-id": { schema: { type: "string" } } },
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

function rebaseReferences(schema: JsonSchema | boolean, root: string) {
  if (typeof schema === "boolean") return
  // Zod's local pointers are relative to the generated schema.
  if (schema.$ref?.startsWith("#")) {
    schema.$ref = root + schema.$ref.slice(1)
  }
  for (const children of [
    schema.$defs,
    schema.properties,
    schema.patternProperties,
  ]) {
    for (const child of Object.values(children ?? {}))
      rebaseReferences(child, root)
  }
  for (const child of [
    ...(Array.isArray(schema.items) ? schema.items : [schema.items]),
    ...(schema.prefixItems ?? []),
    ...(schema.anyOf ?? []),
    ...(schema.allOf ?? []),
    ...(schema.oneOf ?? []),
    schema.additionalProperties,
    schema.propertyNames,
    schema.contentSchema,
    schema.not,
  ]) {
    if (child !== undefined) rebaseReferences(child, root)
  }
}

function objectShape(schema: JsonSchema) {
  const prefix = "#/$defs/"
  const ref = schema.$ref
  if (!ref?.startsWith(prefix)) return schema
  const name = ref
    .slice(prefix.length)
    .replaceAll("~1", "/")
    .replaceAll("~0", "~")
  return schema.$defs?.[name] ?? schema
}

/** Documents the routes and envelopes of the mounted REST adapters. */
export function createOpenApiDocument(
  adapters: readonly RestAdapter[],
  options: z.input<typeof openApiInfoSchema> = {}
) {
  const info = openApiInfoSchema.parse(options)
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
  const unsupportedMedia = describeError(
    "ErrorEnvelope",
    "UNSUPPORTED_MEDIA_TYPE",
    415,
    "Unsupported media type"
  )
  const internal = describeError(
    "ErrorEnvelope",
    "INTERNAL",
    500,
    "Internal server error"
  )

  const paths: Record<string, Record<string, object>> = {}
  const tags = new Set<string>()
  for (const adapter of adapters) {
    for (const {
      moduleId,
      name,
      pathname,
      method,
      definition,
      errors,
      item,
      created,
    } of adapter.describeRoutes()) {
      const operationId = `${moduleId}.${name}`
      const input = addSchema(`${operationId}.Input`, definition.input, "input")
      const response = addSchema(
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
      const { id, ...bodyProperties } = shape.properties ?? {}
      const queryParameters =
        method === "GET"
          ? Object.entries(
              item ? bodyProperties : (shape.properties ?? {})
            ).map(([name, schema]) => ({
              name,
              in: "query",
              required: shape.required?.includes(name) ?? false,
              schema,
            }))
          : []
      const parameters = item
        ? [
            {
              name: "id",
              in: "path",
              required: true,
              schema: id ?? { type: "string" },
            },
            ...queryParameters,
          ]
        : queryParameters
      const bodyRequired = item
        ? shape.required?.filter((name) => name !== "id")
        : shape.required
      const tag = titleCase(moduleId)
      tags.add(tag)
      const operationErrors = [invalidInput, internal]
      if (method !== "GET") operationErrors.push(invalidJson, unsupportedMedia)
      if (definition.auth !== "public") operationErrors.push(unauthenticated)
      if (typeof definition.auth === "object") operationErrors.push(forbidden)
      for (const [code, error] of errors ?? []) {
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
        summary: definition.label ?? titleCase(name),
        description: definition.description,
        ...(method === "GET" || item ? { parameters } : {}),
        ...(method !== "GET" &&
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
          [created ? 201 : 200]: {
            description: "Successful operation",
            ...(created
              ? { headers: { Location: { schema: { type: "string" } } } }
              : {}),
            content: jsonContent({ $ref: response.$ref }),
          },
          ...errorResponses,
        },
      }
    }
  }

  return {
    openapi: "3.1.0",
    info,
    servers: [{ url: "/" }],
    tags: Array.from(tags, (name) => ({ name })),
    paths,
    components: { schemas },
  }
}
