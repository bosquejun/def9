import { z } from "zod"

import { objectShape, type JsonSchema } from "../openapi/json-schema.ts"

type JsonScalar = string | number | boolean

/** What a schema accepts that a URL can carry. */
type Accepted = {
  /** Whether any text passes, as for a plain string or an unknown value. */
  text: boolean
  /** The exact strings, numbers and booleans an enum or a literal lists. */
  literals: Set<JsonScalar>
  number: boolean
  boolean: boolean
  array?: Accepted
}

const numberPattern = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/

/** Resolves a schema's local reference and lists the alternatives it combines. */
function* alternatives(
  schema: JsonSchema,
  root: JsonSchema,
  seen = new Set<JsonSchema>()
): Generator<JsonSchema> {
  if (seen.has(schema)) return
  seen.add(schema)
  if (schema.$ref !== undefined) {
    const target =
      schema.$ref === "#"
        ? root
        : objectShape({ $ref: schema.$ref, $defs: root.$defs })
    yield* alternatives(target, root, seen)
    return
  }
  const branches = [
    ...(schema.anyOf ?? []),
    ...(schema.oneOf ?? []),
    ...(schema.allOf ?? []),
  ]
  if (branches.length === 0 || schema.properties) yield schema
  for (const branch of branches) {
    if (typeof branch === "object") yield* alternatives(branch, root, seen)
  }
}

function readAccepted(schemas: Iterable<JsonSchema>, root: JsonSchema) {
  const accepted: Accepted = {
    text: false,
    literals: new Set(),
    number: false,
    boolean: false,
  }
  for (const schema of schemas) {
    for (const option of alternatives(schema, root)) {
      const values = option.const !== undefined ? [option.const] : option.enum
      if (values) {
        for (const value of values) {
          if (value !== null && typeof value !== "object") {
            accepted.literals.add(value as JsonScalar)
          }
        }
        continue
      }
      const types = [option.type ?? "unknown"].flat()
      for (const type of types) {
        if (type === "string" || type === "unknown") accepted.text = true
        if (type === "number" || type === "integer") accepted.number = true
        if (type === "boolean") accepted.boolean = true
        if (type === "array") {
          const items = [option.items ?? {}, ...(option.prefixItems ?? [])]
            .flat()
            .filter((item) => typeof item === "object")
          accepted.array = readAccepted(items, root)
        }
      }
    }
  }
  return accepted
}

function acceptsOne({ text, literals, number, boolean }: Accepted) {
  return text || literals.size > 0 || number || boolean
}

/** The value a piece of text stands for, or the text itself when nothing else fits. */
function readText(text: string, accepted: Accepted): JsonScalar {
  if (accepted.literals.has(text) || accepted.text) return text
  for (const literal of accepted.literals) {
    if (String(literal) === text) return literal
  }
  if (accepted.number && numberPattern.test(text)) {
    const number = Number(text)
    // A number too large to hold is left as text, for the schema to refuse.
    return Number.isFinite(number) ? number : text
  }
  if (accepted.boolean && (text === "true" || text === "false")) {
    return text === "true"
  }
  return text
}

function readValues(values: readonly string[], accepted: Accepted) {
  const { array } = accepted
  if (values.length === 1 && (!array || acceptsOne(accepted))) {
    return readText(values[0], accepted)
  }
  // A name without a value is an empty list, since leaving it out means "not given".
  if (array && values.length === 1 && values[0] === "") return []
  // A repeated name that isn't a list stays an array, so the input schema refuses it.
  return values.map((value) => readText(value, array ?? accepted))
}

/**
 * Builds the reader that turns a query's URL parameters into its input. Text
 * becomes a number or a boolean where the schema asks for one, and a repeated
 * name becomes a list. Throws for a field that a URL can't carry.
 * @param operation The operation's full name, for the error message.
 * @param item Whether the path supplies `id`.
 */
export function createQueryReader(
  operation: string,
  input: z.ZodType,
  item: boolean
) {
  const root = z.toJSONSchema(input, { io: "input", unrepresentable: "any" })
  const declared = new Map<string, JsonSchema[]>()
  for (const { properties } of alternatives(root, root)) {
    for (const [name, schema] of Object.entries(properties ?? {})) {
      if (typeof schema !== "object") continue
      const schemas = declared.get(name) ?? []
      schemas.push(schema)
      declared.set(name, schemas)
    }
  }
  const fields = new Map<string, Accepted>()
  for (const [name, schemas] of declared) {
    if (item && name === "id") continue
    const accepted = readAccepted(schemas, root)
    if (
      !acceptsOne(accepted) &&
      !(accepted.array && acceptsOne(accepted.array))
    ) {
      throw new Error(
        `Query ${operation} can't read "${name}" from a URL. Use a string, number, boolean, or a list of them, or declare a mutation.`
      )
    }
    fields.set(name, accepted)
  }
  const undeclared = readAccepted([{}], root)

  return (parameters: URLSearchParams) =>
    Object.fromEntries(
      [...new Set(parameters.keys())]
        // Code that copies fields one by one would set the prototype.
        .filter((name) => name !== "__proto__")
        .map((name) => [
          name,
          readValues(parameters.getAll(name), fields.get(name) ?? undeclared),
        ])
    )
}

/** A query input that can't be written into a URL. */
export class QueryInputError extends Error {
  constructor(
    readonly field: string,
    message: string
  ) {
    super(message)
    this.name = "QueryInputError"
  }
}

function writeValue(field: string, value: unknown) {
  if (typeof value === "string") return value
  if (typeof value === "boolean" || typeof value === "bigint") {
    return String(value)
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString()
  }
  throw new QueryInputError(
    field,
    value === null
      ? "A URL can't carry null. Leave the field out instead."
      : "A URL only carries strings, numbers, booleans, dates, and lists of them."
  )
}

/** Writes a query's input as URL parameters that the REST adapter reads back. */
export function writeQuery(input: Readonly<Record<string, unknown>>) {
  const parameters = new URLSearchParams()
  for (const [name, value] of Object.entries(input)) {
    if (value === undefined) continue
    if (!Array.isArray(value)) {
      parameters.append(name, writeValue(name, value))
    } else if (value.length === 0) {
      parameters.append(name, "")
    } else if (value.length === 1 && value[0] === "") {
      throw new QueryInputError(
        name,
        "A URL can't carry a list with one empty string."
      )
    } else {
      for (const item of value) parameters.append(name, writeValue(name, item))
    }
  }
  return parameters
}
