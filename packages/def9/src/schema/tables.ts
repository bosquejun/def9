import { z, type ZodObject, type ZodType } from "zod"

import type { DatabaseCodecs } from "../data/codecs.ts"
import { describeKind } from "../data/column-kinds.ts"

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

/** The default as JSON, with a date as ISO text. */
function jsonDefault(field: ZodType) {
  return z.toJSONSchema(field, { io: "output", unrepresentable: "any" }).default
}

/**
 * The field's default, unless it changes between calls. A new ID or the current
 * time isn't one value every existing row can share.
 */
function fixedDefault(field: ZodType) {
  const value = jsonDefault(field)
  if (value === undefined || value === null) return undefined
  // Let the clock move, so a default made from the current time shows itself.
  const start = Date.now()
  while (Date.now() < start + 2);
  return JSON.stringify(jsonDefault(field)) === JSON.stringify(value)
    ? value
    : undefined
}

function describeField(
  name: string,
  field: ZodType,
  primaryKey: boolean,
  codecs: DatabaseCodecs
): ModelColumn {
  const { kind, nullable } = describeKind(field)
  const codec =
    kind === "boolean" || kind === "date" || kind === "json"
      ? codecs[kind]
      : undefined
  const described = { name, nullable, primaryKey }
  const value = fixedDefault(field)
  if (kind === "text" || kind === "integer" || kind === "real") {
    return {
      ...described,
      type: kind,
      ...((typeof value === "string" || typeof value === "number") && {
        default: value,
      }),
    }
  }
  if (!codec) return { ...described, type: "other" }
  const { type, encode } = codec as NonNullable<DatabaseCodecs["json"]>
  return {
    ...described,
    type,
    ...(value !== undefined && {
      default: encode(kind === "date" ? new Date(value as string) : value),
    }),
  }
}

/** Describes the tables that models need. Models sharing a table add up. */
export function modelTables(
  models: Iterable<{
    table: string
    schema: ZodObject
    primaryKey: { column: string }
  }>,
  codecs: DatabaseCodecs = {}
) {
  const tables = new Map<string, ModelTable>()
  for (const { table, schema, primaryKey } of models) {
    const described = tables.get(table) ?? { name: table, columns: [] }
    tables.set(table, described)
    for (const [name, field] of Object.entries(schema.shape)) {
      if (described.columns.some((column) => column.name === name)) continue
      described.columns.push(
        describeField(
          name,
          field as ZodType,
          name === primaryKey.column,
          codecs
        )
      )
    }
  }
  return [...tables.values()]
}
