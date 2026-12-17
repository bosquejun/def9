import { z, type ZodObject } from "zod"

/** What a column holds, whatever the database calls its type. */
export type ColumnKind =
  "text" | "integer" | "real" | "boolean" | "date" | "json" | "other"

type Field = z.core.$ZodType

function valueKind(value: unknown): ColumnKind | "null" {
  if (value === null) return "null"
  if (typeof value === "string") return "text"
  if (typeof value === "number") return "real"
  return typeof value === "boolean" ? "boolean" : "other"
}

/** The kinds of value a field's output can have, with "null" for NULL. */
function valueKinds(
  field: Field,
  open: ReadonlySet<Field> = new Set()
): (ColumnKind | "null")[] {
  if (open.has(field)) return ["other"]
  const inside = new Set(open).add(field)
  const { def, values } = (field as z.core.$ZodTypes)._zod
  switch (def.type) {
    case "string":
    case "template_literal":
      return ["text"]
    case "number":
      return [z.toJSONSchema(field).type === "integer" ? "integer" : "real"]
    case "boolean":
    case "date":
    case "null":
      return [def.type]
    case "enum":
    case "literal":
      return [...(values ?? [])].map(valueKind)
    case "nullable":
      return ["null", ...valueKinds(def.innerType, inside)]
    case "optional":
    case "default":
    case "prefault":
    case "nonoptional":
    case "readonly":
    case "catch":
      return valueKinds(def.innerType, inside)
    case "lazy":
      return valueKinds(def.getter(), inside)
    case "union":
      return def.options.flatMap((option) => valueKinds(option, inside))
    case "intersection":
      return [def.left, def.right].flatMap((side) => valueKinds(side, inside))
    case "pipe": {
      // Reading a row parses it again, so both ends must accept the same value.
      const output = valueKinds(def.out, inside)
      const same =
        (def.in as z.core.$ZodTypes)._zod.def.type === "transform" ||
        combine(valueKinds(def.in, inside)) === combine(output)
      return same ? output : ["other"]
    }
    case "object":
    case "array":
    case "tuple":
    case "record":
      return [survivesJson(field) ? "json" : "other"]
    default:
      return ["other"]
  }
}

/** The one kind that stores every given value. */
function combine(values: Iterable<ColumnKind | "null">): ColumnKind {
  const kinds = new Set(values)
  kinds.delete("null")
  if (kinds.has("real")) kinds.delete("integer")
  const [only, ...others] = kinds as Set<ColumnKind>
  if (!others.length) return only ?? "other"
  // A value that may be an object or a scalar, such as z.json(), is all JSON.
  return kinds.has("json") && !kinds.has("other") && !kinds.has("date")
    ? "json"
    : "other"
}

/** Whether a value comes back from JSON text as the field describes it. */
function survivesJson(field: Field, seen = new Set<Field>()): boolean {
  if (seen.has(field)) return true
  seen.add(field)
  const every = (fields: Iterable<Field | null | undefined>) =>
    [...fields].every((inner) => !inner || survivesJson(inner, seen))
  const { def } = (field as z.core.$ZodTypes)._zod
  switch (def.type) {
    case "any":
    case "unknown":
    case "never":
      return true
    case "nullable":
    case "optional":
    case "default":
    case "prefault":
    case "nonoptional":
    case "readonly":
    case "catch":
      return every([def.innerType])
    case "lazy":
      return every([def.getter()])
    case "union":
      return every(def.options)
    case "intersection":
      return every([def.left, def.right])
    case "object":
      return every([...Object.values(def.shape), def.catchall])
    case "array":
      return every([def.element])
    case "tuple":
      return every([...def.items, def.rest])
    case "record":
      return every([def.valueType])
    default: {
      const kinds = valueKinds(field)
      return !kinds.includes("other") && !kinds.includes("date")
    }
  }
}

/** Describes how a model field is stored. */
export function describeKind(field: Field) {
  const kinds = valueKinds(field)
  return {
    kind: combine(kinds),
    nullable: kinds.includes("null") || field._zod.optout === "optional",
  }
}

const cache = new WeakMap<ZodObject, ReadonlyMap<string, ColumnKind>>()

/** The kind of each column in a model schema. */
export function columnKinds(schema: ZodObject) {
  let kinds = cache.get(schema)
  if (!kinds) {
    kinds = new Map(
      Object.entries(schema.shape).map(([name, field]) => [
        name,
        describeKind(field).kind,
      ])
    )
    cache.set(schema, kinds)
  }
  return kinds
}
