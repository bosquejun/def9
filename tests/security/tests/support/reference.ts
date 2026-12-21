import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js"
import formats from "ajv-formats"
import { z } from "zod"

const schema = z.record(z.string(), z.unknown())
const content = z.object({ "application/json": z.object({ schema }) })
const operationSchema = z.object({
  parameters: z
    .array(
      z.object({
        name: z.string(),
        in: z.enum(["path", "query", "header"]),
        required: z.boolean().optional(),
        schema,
      })
    )
    .default([]),
  requestBody: z.object({ content }).optional(),
  responses: z.record(z.string(), z.object({ content })),
})
const documentSchema = z.looseObject({
  paths: z.record(z.string(), z.record(z.string(), operationSchema)),
})

/**
 * Reads the app's OpenAPI document with a validator Def9 doesn't use, so a
 * mistake in how Def9 writes its schemas isn't repeated when checking them.
 */
export function readReference(input: unknown) {
  const document = documentSchema.parse(input)
  const ajv = new Ajv2020({ strict: false, allErrors: true })
  formats.default(ajv)
  ajv.addSchema(document, "api")
  const compiled = new Map<object, ValidateFunction>()

  function validator(source: object) {
    const known = compiled.get(source)
    if (known) return known
    const rebased = JSON.stringify(source).replaceAll(
      '"#/components',
      '"api#/components'
    )
    const validate = ajv.compile(JSON.parse(rebased))
    compiled.set(source, validate)
    return validate
  }

  /** Follows a reference to the schema it names. */
  function resolve(source: Record<string, unknown>) {
    if (typeof source.$ref !== "string") return source
    const name = source.$ref.replace("#/components/schemas/", "")
    const { components } = z
      .looseObject({
        components: z.object({ schemas: z.record(z.string(), schema) }),
      })
      .parse(document)
    return components.schemas[name]
  }

  const routes = Object.entries(document.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([verb, operation]) => ({
      name: `${verb.toUpperCase()} ${path}`,
      method: verb.toUpperCase(),
      path,
      query: operation.parameters.filter((field) => field.in === "query"),
      body:
        operation.requestBody &&
        resolve(operation.requestBody.content["application/json"].schema),
      responses: operation.responses,
    }))
  )

  /** Finds the documented route of a request, preferring a literal path to /{id}. */
  function find(method: string, url: string) {
    const [path] = url.split("?")
    const item = path.replace(/\/[^/]*$/, "/{id}")
    const candidates = routes.filter((route) => route.method === method)
    return (
      candidates.find((route) => route.path === path) ??
      candidates.find((route) => route.path === item)
    )
  }

  return {
    routes,

    /** What a response does that its documentation doesn't say, if anything. */
    problemWith(method: string, url: string, status: number, body: unknown) {
      const route = find(method, url)
      if (!route) return undefined
      const documented = route.responses[status]
      if (!documented) return `${route.name} doesn't document status ${status}`
      const validate = validator(documented.content["application/json"].schema)
      if (validate(body)) return undefined
      return `${route.name} ${status} doesn't match its schema: ${ajv.errorsText(validate.errors)}`
    },

    /** Whether the documentation says a route accepts this body. */
    accepts: (body: object, value: unknown) => validator(body)(value),
  }
}

export type Route = ReturnType<typeof readReference>["routes"][number]
