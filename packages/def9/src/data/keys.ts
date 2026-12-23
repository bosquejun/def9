import { z, ZodObject } from "zod"

import type { Module } from "../contract/module.ts"
import { columnKinds } from "./column-kinds.ts"

type ReferencedModel = {
  module: Module
  table: string
  schema: ZodObject
  primaryKey: { column: string }
}
const modelShapeSchema = z.looseObject({
  // A module with options is a function, and resolveModelKeys() compares it.
  module: z.unknown(),
  table: z.string(),
  schema: z.instanceof(ZodObject),
  primaryKey: z.looseObject({ column: z.string() }),
})

const foreignKeySchema = z
  .strictObject({
    model: z
      .custom<ReferencedModel | "self">(
        (value) =>
          value === "self" || modelShapeSchema.safeParse(value).success,
        'Expected a model from defineModel(), or "self"'
      )
      .describe("Model whose primary key the column holds."),
    onDelete: z
      .enum(["restrict", "cascade", "setNull"])
      .default("restrict")
      .describe(
        "What happens to this row when the one it refers to is deleted: refuse the deletion, delete this row too, or set the column to NULL."
      ),
  })
  .describe("A column that holds the primary key of another row.")
type ForeignKey = z.infer<typeof foreignKeySchema>

/**
 * Refers to another model of the same module by its primary key. Pass "self"
 * for a model that refers to itself, such as a tree.
 */
export function fk(
  model: ForeignKey["model"],
  options: Omit<z.input<typeof foreignKeySchema>, "model"> = {}
): ForeignKey {
  return Object.freeze(foreignKeySchema.parse({ ...options, model }))
}

const columnListsSchema = z
  .array(z.union([z.string(), z.array(z.string()).nonempty().readonly()]))
  .readonly()

/** The options every form of defineModel() takes for keys and indexes. */
export const modelKeyFields = {
  foreignKeys: z
    .record(z.string(), foreignKeySchema)
    .optional()
    .describe("Columns that refer to rows of the module's models, with fk()."),
  unique: columnListsSchema
    .optional()
    .describe(
      "Columns whose values no two rows share. An array names columns that are unique together."
    ),
  indexes: columnListsSchema
    .optional()
    .describe(
      "Columns to index for filtering and sorting. An array is one index over several columns, in order. Foreign keys are indexed without being listed."
    ),
  search: z
    .array(z.string())
    .nonempty()
    .readonly()
    .optional()
    .describe(
      "Text columns that findMany({ search }) looks in. Def9 adds a searchText column that holds them in lowercase and without accents."
    ),
  tenant: z
    .boolean()
    .optional()
    .describe(
      "Whether each row belongs to a tenant, such as an organization. Def9 adds an indexed tenantId column, fills it on create, and keeps every read and write to the current operation's tenant."
    ),
}
const modelKeysSchema = z.object(modelKeyFields)
type ModelKeysInput = z.infer<typeof modelKeysSchema>

type ColumnLists<Column extends string> = readonly (
  Column | readonly [Column, ...Column[]]
)[]
/** Key and index options, limited to the model's own columns. */
export type ModelKeys<Column extends string> = {
  foreignKeys?: { readonly [Name in Column]?: ForeignKey }
  unique?: ColumnLists<Column>
  indexes?: ColumnLists<Column>
  /** Text columns that `findMany({ search })` looks in. */
  search?: readonly [Column, ...Column[]]
  /** Whether each row belongs to a tenant. Adds an indexed `tenantId` column that Def9 fills and filters on. */
  tenant?: boolean
}

export type ModelConstraints = {
  foreignKeys: ReadonlyMap<
    string,
    { table: string; column: string; onDelete: ForeignKey["onDelete"] }
  >
  indexes: readonly { columns: string[]; unique: boolean }[]
}

/** Checks a model's keys and indexes against its columns. */
export function resolveModelKeys(
  model: ReferencedModel,
  options: ModelKeysInput
): ModelConstraints {
  const { module, table, schema, primaryKey } = model
  const kinds = columnKinds(schema)

  function lists(entries: ModelKeysInput["unique"] = []) {
    return entries.map((entry) => {
      const columns = [entry].flat() as string[]
      for (const column of columns) {
        if (!kinds.has(column)) {
          throw new Error(`Model ${table} has no column ${column} to index`)
        }
      }
      if (new Set(columns).size !== columns.length) {
        throw new Error(`An index of ${table} repeats a column`)
      }
      return columns
    })
  }

  const foreignKeys = new Map(
    Object.entries(options.foreignKeys ?? {}).map(
      ([column, { model: reference, onDelete }]) => {
        const label = `${table}.${column}`
        const target = reference === "self" ? model : reference
        if (!kinds.has(column)) {
          throw new Error(
            `Model ${table} has no column ${column} to refer from`
          )
        }
        if (target.module !== module) {
          throw new Error(
            `${label} refers to a model of module ${target.module.id}. A foreign key can only refer to the same module.`
          )
        }
        const key = target.primaryKey.column
        if (kinds.get(column) !== columnKinds(target.schema).get(key)) {
          throw new Error(
            `${label} has another type than ${target.table}.${key}, which it refers to`
          )
        }
        if (
          onDelete === "setNull" &&
          !schema.shape[column].safeParse(null).success
        ) {
          throw new Error(
            `${label} must be .nullable() for onDelete: "setNull"`
          )
        }
        return [column, { table: target.table, column: key, onDelete }]
      }
    )
  )

  for (const column of options.search ?? []) {
    if (kinds.get(column) !== "text") {
      throw new Error(
        `Model ${table} can only search text columns, not ${column}`
      )
    }
  }

  const indexes = [
    ...lists(options.unique).map((columns) => ({ columns, unique: true })),
    ...lists(options.indexes).map((columns) => ({ columns, unique: false })),
  ]
  // Deleting a row looks for the ones that refer to it, which needs an index.
  for (const column of foreignKeys.keys()) {
    if (
      column !== primaryKey.column &&
      !indexes.some(({ columns }) => columns[0] === column)
    ) {
      indexes.push({ columns: [column], unique: false })
    }
  }
  return { foreignKeys, indexes }
}
