import { z, type ZodObject, type ZodType } from "zod"

export const columnTypeSchema = z.enum(["text", "integer", "real", "other"])

/** A table as the database has it, or as a model needs it. */
export const tableSchema = z
  .object({
    name: z.string().min(1),
    columns: z.array(
      z.object({
        name: z.string().min(1),
        type: columnTypeSchema.describe(
          'How the database stores the column. "other" covers types Def9 models don\'t use.'
        ),
        nullable: z.boolean(),
        primaryKey: z.boolean(),
      })
    ),
    indexes: z
      .array(z.object({ columns: z.array(z.string()), unique: z.boolean() }))
      .optional()
      .describe(
        "Indexes and unique constraints on columns, except the primary key's."
      ),
  })
  .describe("One database table with its columns and indexes.")
export type Table = z.infer<typeof tableSchema>
type Column = Table["columns"][number]

/** A column a model declares. */
export type ModelColumn = Column & {
  /** A fixed default for rows that exist before the column does. */
  default?: string | number
}
export type ModelTable = { name: string; columns: ModelColumn[] }

type JsonSchema = {
  type?: string | string[]
  enum?: unknown[]
  const?: unknown
  anyOf?: JsonSchema[]
  oneOf?: JsonSchema[]
  default?: unknown
}

function jsonSchema(field: ZodType) {
  return z.toJSONSchema(field, {
    io: "output",
    unrepresentable: "any",
  }) as JsonSchema
}

function valueTypes(schema: JsonSchema): string[] {
  const options = schema.anyOf ?? schema.oneOf
  if (options) return options.flatMap(valueTypes)
  if (schema.type) return [schema.type].flat()
  const values = schema.enum ?? ("const" in schema ? [schema.const] : [])
  if (!values.length) return ["unknown"]
  return values.map((value) => (value === null ? "null" : typeof value))
}

function describeField(
  name: string,
  field: ZodType,
  primaryKey: boolean
): ModelColumn {
  const schema = jsonSchema(field)
  const types = new Set(valueTypes(schema))
  const nullable = types.delete("null") || field._zod.optout === "optional"
  if (types.has("number")) types.delete("integer")
  const [only, ...others] = types
  const storage = {
    string: "text",
    integer: "integer",
    number: "real",
  } as const
  const type =
    others.length || !Object.hasOwn(storage, only)
      ? "other"
      : storage[only as keyof typeof storage]
  const value = schema.default
  // A default that changes between calls, such as a new ID, isn't one value
  // every existing row can share.
  const fixed =
    (typeof value === "string" || typeof value === "number") &&
    jsonSchema(field).default === value
  return {
    name,
    type,
    nullable,
    primaryKey,
    ...(fixed && { default: value }),
  }
}

/** Describes the tables that models need. Models sharing a table add up. */
export function modelTables(
  models: Iterable<{
    table: string
    schema: ZodObject
    primaryKey: { column: string }
  }>
) {
  const tables = new Map<string, ModelTable>()
  for (const { table, schema, primaryKey } of models) {
    const described = tables.get(table) ?? { name: table, columns: [] }
    tables.set(table, described)
    for (const [name, field] of Object.entries(schema.shape)) {
      if (described.columns.some((column) => column.name === name)) continue
      described.columns.push(
        describeField(name, field as ZodType, name === primaryKey.column)
      )
    }
  }
  return [...tables.values()]
}
