import { z, ZodObject } from "zod"

import {
  cursorPositionSchema,
  cursorValueSchema,
  page,
  Page,
  paginationInputSchema,
} from "./pagination.js"
import type { DatabaseConnection } from "./providers.js"
import type { Module } from "./schemas.js"

const readOptionsSchema = z
  .strictObject({
    select: z
      .array(z.string())
      .nonempty()
      .readonly()
      .describe("Model columns to include in each returned row."),
    orderBy: z
      .array(z.tuple([z.string(), z.enum(["asc", "desc"])]).readonly())
      .readonly()
      .optional()
      .describe(
        "Columns and sort directions in the order they should be applied."
      ),
    where: z
      .tuple([z.string(), z.union([z.string(), z.number()])])
      .readonly()
      .optional()
      .describe("Column and value to match by equality."),
    after: z
      .array(cursorValueSchema)
      .nonempty()
      .readonly()
      .optional()
      .describe(
        "Exclusive cursor values in the same order as the sort columns."
      ),
    limit: z
      .int()
      .nonnegative()
      .optional()
      .describe("Maximum number of rows to return."),
  })
  .describe("Projection, ordering, and limit for a model read.")

export type ModelReadOptions = z.infer<typeof readOptionsSchema>

type Column<Schema extends ZodObject> = Extract<keyof Schema["shape"], string>
type ModelReference<
  Owner extends Module,
  Schema extends ZodObject,
  Key extends string,
> = {
  module: Owner
  table: string
  schema: Schema
  primaryKey: { column: Key }
}
type Equality<Schema extends ZodObject> = {
  [Name in Column<Schema>]: readonly [
    Name,
    Extract<z.output<Schema>[Name], string | number>,
  ]
}[Column<Schema>]
type SortColumn<Schema extends ZodObject> = {
  [Name in Column<Schema>]: z.output<Schema>[Name] extends string | number
    ? Name
    : never
}[Column<Schema>]
type FindOptions<Schema extends ZodObject, Selection> = Omit<
  ModelReadOptions,
  "select" | "orderBy" | "where"
> & {
  select: Selection
  orderBy?: readonly (readonly [Column<Schema>, "asc" | "desc"])[]
  where?: Equality<Schema>
  pagination?: never
}

type Selection<Schema extends ZodObject> = readonly [
  Column<Schema>,
  ...Column<Schema>[],
]
type Selected<
  Schema extends ZodObject,
  Fields extends Selection<Schema>,
> = Pick<z.output<Schema>, Fields[number] & keyof z.output<Schema>>

type PageOptions<Schema extends ZodObject, Fields> = Pick<
  FindOptions<Schema, Fields>,
  "select" | "where"
> & {
  orderBy: readonly [readonly [SortColumn<Schema>, "asc" | "desc"]]
  pagination: z.input<typeof paginationInputSchema>
  after?: never
  limit?: never
}

export type ModelAccess<Owner extends Module> = <
  Schema extends ZodObject,
  const Key extends string,
>(
  definition: ModelReference<Owner, Schema, Key>
) => {
  /** Reads a model by its primary key. Resolves to null when the row is missing. */
  findById<const Fields extends Selection<Schema>>(
    id: Extract<
      z.output<Schema>[Key & keyof z.output<Schema>],
      string | number
    >,
    options: { select: Fields }
  ): Promise<Selected<Schema, Fields> | null>
  findMany<const Fields extends Selection<Schema>>(
    options: PageOptions<Schema, Fields>
  ): Promise<Page<Selected<Schema, Fields>[]>>
  findMany<const Fields extends Selection<Schema>>(
    options: FindOptions<Schema, Fields>
  ): Promise<Selected<Schema, Fields>[]>
}

const modelReferenceSchema = z
  .object({
    table: z.string().min(1).describe("Database table for the model."),
    primaryKey: z.object({ column: z.string() }),
    schema: z
      .instanceof(ZodObject)
      .describe("Zod schema that defines the model's database columns."),
  })
  .describe("Model metadata used to validate and execute reads.")

export function createModelAccess(
  module: Module,
  getDatabase?: () => DatabaseConnection | undefined
): ModelAccess<Module> {
  return function model<Schema extends ZodObject, const Key extends string>(
    definition: ModelReference<Module, Schema, Key>
  ) {
    if (definition.module !== module) {
      throw new Error(`Module ${module.id} can only access its own models`)
    }
    const { table, schema, primaryKey } = modelReferenceSchema.parse(definition)
    const column = z
      .string()
      .refine((name) => Object.hasOwn(schema.shape, name), {
        message: `Expected a column declared by model ${table}`,
      })
    const sort = z.tuple([column, z.enum(["asc", "desc"])]).readonly()
    const optionsSchema = readOptionsSchema.extend({
      select: z.array(column).nonempty().readonly(),
      orderBy: z.array(sort).readonly().optional(),
      where: z
        .tuple([column, cursorValueSchema])
        .readonly()
        .refine(
          ([name, value]) => schema.shape[name]?.safeParse(value).success,
          { message: "Expected a value matching the model column schema" }
        )
        .optional(),
    })
    const findOptionsSchema = z.union([
      optionsSchema.refine(
        ({ after, orderBy }) => !after || after.length === orderBy?.length,
        { path: ["after"], message: "Expected one value per sort column" }
      ),
      optionsSchema.omit({ after: true, limit: true }).extend({
        orderBy: z.tuple([sort]).readonly(),
        pagination: paginationInputSchema,
      }),
    ])

    async function read(options: ModelReadOptions) {
      const database = getDatabase?.()
      if (!database?.findMany) {
        throw new Error(
          `Model ${table} requires a database with model read support`
        )
      }
      const projection = z.object(
        Object.fromEntries(
          options.select.map((name) => [name, schema.shape[name]])
        )
      )
      return z
        .array(projection)
        .parseAsync(await database.findMany(table, options))
    }

    async function findMany<const Fields extends Selection<Schema>>(
      options: PageOptions<Schema, Fields>
    ): Promise<Page<Selected<Schema, Fields>[]>>
    async function findMany<const Fields extends Selection<Schema>>(
      options: FindOptions<Schema, Fields>
    ): Promise<Selected<Schema, Fields>[]>
    async function findMany<const Fields extends Selection<Schema>>(
      options: FindOptions<Schema, Fields> | PageOptions<Schema, Fields>
    ) {
      const parsed = findOptionsSchema.parse(options)
      if (!("pagination" in parsed)) return read(parsed)

      const {
        select,
        orderBy: [sort],
        where,
        pagination,
      } = parsed
      const [sortColumn] = sort
      const key = column.parse(primaryKey.column)
      const columns = [...select]
      for (const name of [sortColumn, key]) {
        if (!columns.includes(name)) columns.push(name)
      }
      const rows = await read({
        select: columns,
        orderBy: [sort, [key, "asc"]],
        where,
        after: pagination.cursor,
        limit: pagination.limit + 1,
      })
      const result = page(rows, pagination.limit, (row) =>
        cursorPositionSchema.parse([row[sortColumn], row[key]])
      )
      if (columns.length === select.length) return result
      return new Page(
        result.data.map((row) =>
          Object.fromEntries(select.map((name) => [name, row[name]]))
        ),
        result.pagination
      )
    }

    async function findById<const Fields extends Selection<Schema>>(
      id: string | number,
      { select }: { select: Fields }
    ) {
      const [row] = await read(
        optionsSchema.parse({
          select,
          where: [primaryKey.column, id],
          limit: 1,
        })
      )
      return (row as Selected<Schema, Fields> | undefined) ?? null
    }

    return { findById, findMany }
  }
}
