import { z } from "zod"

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

function errorResponse(description: string) {
  return {
    description,
    headers: { "x-request-id": { schema: { type: "string" } } },
    content: jsonContent({ $ref: "#/components/schemas/ErrorEnvelope" }),
  }
}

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

  addSchema("ErrorEnvelope", errorEnvelopeSchema, "output")
  const paths: Record<string, Record<string, object>> = {}
  const tags = new Set<string>()
  for (const adapter of adapters) {
    for (const {
      moduleId,
      name,
      pathname,
      method,
      definition,
      item,
      created,
    } of adapter.describeRoutes()) {
      const operationId = `${moduleId}.${name}`
      const input = addSchema(`${operationId}.Input`, definition.input, "input")
      const output =
        item && definition.output instanceof z.ZodNullable
          ? definition.output.unwrap()
          : definition.output
      const response = addSchema(
        `${operationId}.Response`,
        successEnvelopeSchema.omit({ meta: true }).extend({
          data: z.nonoptional(output),
          ...("paginate" in definition && definition.paginate
            ? { meta: successEnvelopeSchema.shape.meta.unwrap() }
            : {}),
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
          400: errorResponse("Invalid input"),
          ...(item ? { 404: errorResponse("Resource not found") } : {}),
          ...(method === "GET"
            ? {}
            : { 415: errorResponse("Unsupported media type") }),
          500: errorResponse("Internal server error"),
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
