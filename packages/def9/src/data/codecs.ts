import { z, type ZodObject } from "zod"

import { columnKinds } from "./column-kinds.ts"
import type { Conditions, ScalarValue } from "./conditions.ts"

function codecSchema<Value>(stores: string) {
  return z
    .strictObject({
      type: z
        .enum(["text", "integer", "real"])
        .describe("Column type that generated migrations use."),
      encode: z
        .custom<(value: Value) => string | number>(
          (value) => typeof value === "function"
        )
        .describe("Turn a model value into the stored one."),
      decode: z
        .custom<(value: unknown) => unknown>(
          (value) => typeof value === "function"
        )
        .describe(
          "Turn a stored value into the model's. Return a value it doesn't recognize unchanged, and the model schema rejects it."
        ),
    })
    .optional()
    .describe(stores)
}

export const databaseCodecsSchema = z
  .strictObject({
    boolean: codecSchema<boolean>("Stores z.boolean() columns."),
    date: codecSchema<Date>(
      "Stores z.date() columns. Stored values must sort in time order."
    ),
    json: codecSchema<unknown>("Stores object and array columns."),
  })
  .describe(
    "How the database stores values it has no type for. Def9 applies them to rows, conditions and cursors. Without them, values pass unchanged."
  )
export type DatabaseCodecs = z.infer<typeof databaseCodecsSchema>

/** Values a driver may store as they are in a column Def9 has no codec for. */
function isPlainValue(value: unknown) {
  return (
    typeof value !== "boolean" &&
    (typeof value !== "object" || ArrayBuffer.isView(value))
  )
}

/** Converts one model's values between the model and the database. */
export function createRowCodec(
  table: string,
  schema: ZodObject,
  codecs: DatabaseCodecs | undefined
) {
  const kinds = columnKinds(schema)

  function encode(name: string, value: unknown) {
    if (!codecs || value === null || value === undefined) return value
    const kind = kinds.get(name)
    if (kind === "json") return codecs.json ? codecs.json.encode(value) : value
    if (kind === "other" && !isPlainValue(value)) {
      throw new Error(
        `${table}.${name} has a type Def9 can't store. Objects and arrays can hold only values that JSON keeps, so use z.iso.datetime() for a date inside one.`
      )
    }
    // A cursor already holds the stored value, which passes through.
    if (kind === "boolean" && typeof value === "boolean") {
      return codecs.boolean ? codecs.boolean.encode(value) : value
    }
    if (kind === "date" && value instanceof Date) {
      return codecs.date ? codecs.date.encode(value) : value
    }
    return value
  }

  function decode(name: string, value: unknown) {
    const kind = kinds.get(name)
    if (!codecs || value === null || value === undefined) return value
    if (kind !== "boolean" && kind !== "date" && kind !== "json") return value
    const codec = codecs[kind]
    if (!codec) return value
    try {
      return codec.decode(value)
    } catch (error) {
      throw new Error(`${table}.${name} holds a value that isn't ${kind}`, {
        cause: error,
      })
    }
  }

  const mapRow = (
    row: Record<string, unknown>,
    convert: (name: string, value: unknown) => unknown
  ) =>
    Object.fromEntries(
      Object.entries(row).map(([name, value]) => [name, convert(name, value)])
    )

  return {
    encode,
    encodeRow: (row: Record<string, unknown>) => mapRow(row, encode),
    decodeRow: (row: Record<string, unknown>) => mapRow(row, decode),
    encodeConditions: (conditions: Conditions): Conditions =>
      conditions.map(([name, value]) => [
        name,
        Array.isArray(value)
          ? (value.map((item) => encode(name, item)) as [ScalarValue])
          : (encode(name, value) as ScalarValue),
      ]),
  }
}
