import { z, ZodObject } from "zod"

import { createRowCodec } from "./codecs.ts"
import {
  conditionsSchema,
  modelConditions,
  type Conditions,
  scalarValueSchema,
  type Condition,
  type ScalarValue,
} from "./conditions.ts"
import {
  cursorPositionSchema,
  cursorValueSchema,
  page,
  Page,
  paginationInputSchema,
} from "./pagination.ts"
import { rowOperationsFor } from "./transaction.ts"
import type { DatabaseConnection, RowOperations } from "../app/providers.ts"
import type { Module } from "../contract/module.ts"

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
    where: conditionsSchema
      .optional()
      .describe(
        "Conditions every row must meet. An array value matches any of its members."
      ),
    after: z
      .array(scalarValueSchema)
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
  createId?: () => string
  tenant?: boolean
}
type Generated = "createdAt" | "updatedAt"
/** A new row: generated IDs and timestamps may be left out. */
type NewRow<Schema extends ZodObject, Key extends string> = Omit<
  z.input<Schema>,
  Key | Generated
> &
  Partial<Pick<z.input<Schema>, Key | (Generated & keyof z.input<Schema>)>>
type KeyValue<Schema extends ZodObject, Key extends string> = Extract<
  z.output<Schema>[Key & keyof z.output<Schema>],
  string | number
>
/** One condition, or several that must all hold. */
type Where<Schema extends ZodObject> =
  Condition<Schema> | readonly Condition<Schema>[]
type SortColumn<Schema extends ZodObject> = {
  [Name in Column<Schema>]: z.output<Schema>[Name] extends ScalarValue
    ? Name
    : never
}[Column<Schema>]
type FindOptions<Schema extends ZodObject, Selection> = Omit<
  ModelReadOptions,
  "select" | "orderBy" | "where"
> & {
  select: Selection
  orderBy?: readonly (readonly [Column<Schema>, "asc" | "desc"])[]
  where?: Where<Schema>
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
    options: { select: Fields; where?: Where<Schema> }
  ): Promise<Selected<Schema, Fields> | null>
  findMany<const Fields extends Selection<Schema>>(
    options: PageOptions<Schema, Fields>
  ): Promise<Page<Selected<Schema, Fields>[]>>
  findMany<const Fields extends Selection<Schema>>(
    options: FindOptions<Schema, Fields>
  ): Promise<Selected<Schema, Fields>[]>
  /** Inserts a row. Fills in a missing ID and the createdAt and updatedAt timestamps when the model has them. */
  create(values: NewRow<Schema, Key>): Promise<z.output<Schema>>
  /** Updates the given columns of a row and refreshes updatedAt. Resolves to whether the row existed. */
  update(
    id: KeyValue<Schema, Key>,
    values: Partial<Omit<z.input<Schema>, Key>>,
    options?: { where?: Where<Schema> }
  ): Promise<boolean>
  /** Deletes a row by its primary key. Resolves to whether the row existed. */
  delete(
    id: KeyValue<Schema, Key>,
    options?: { where?: Where<Schema> }
  ): Promise<boolean>
}

const modelReferenceSchema = z
  .object({
    table: z.string().min(1).describe("Database table for the model."),
    primaryKey: z.object({ column: z.string() }),
    createId: z
      .custom<() => string>((value) => typeof value === "function")
      .optional()
      .describe("Generates a primary key for new rows."),
    schema: z
      .instanceof(ZodObject)
      .describe("Zod schema that defines the model's database columns."),
    tenant: z
      .boolean()
      .optional()
      .describe("Whether each row belongs to a tenant."),
  })
  .describe("Model metadata used to validate and execute reads.")

/** The column a tenant model keeps its rows' tenant in. */
const tenantColumn = "tenantId"

/**
 * Gives a module typed access to its own models. With a tenant, a model
 * defined with `tenant: true` only ever sees and writes that tenant's rows.
 */
export function createModelAccess(
  module: Module,
  getDatabase?: () => DatabaseConnection | undefined,
  tenant?: string
): ModelAccess<Module> {
  return function model<Schema extends ZodObject, const Key extends string>(
    definition: ModelReference<Module, Schema, Key>
  ) {
    if (definition.module !== module) {
      throw new Error(`Module ${module.id} can only access its own models`)
    }
    const {
      table,
      schema,
      primaryKey,
      createId,
      tenant: tenantOwned,
    } = modelReferenceSchema.parse(definition)

    /** Keeps a tenant model's conditions to the current tenant. */
    function scoped(where: Conditions | undefined): Conditions | undefined {
      if (!tenantOwned) return where
      if (tenant === undefined) {
        throw new Error(
          `Model ${table} belongs to a tenant, but this call runs outside one. Call it from an operation that declares tenant: "required".`
        )
      }
      return [...(where ?? []), [tenantColumn, tenant]]
    }
    const column = z
      .string()
      .refine((name) => Object.hasOwn(schema.shape, name), {
        message: `Expected a column declared by model ${table}`,
      })
    const sort = z.tuple([column, z.enum(["asc", "desc"])]).readonly()
    const conditions = modelConditions(schema)
    const optionsSchema = readOptionsSchema.extend({
      select: z.array(column).nonempty().readonly(),
      orderBy: z.array(sort).readonly().optional(),
      where: conditions.optional(),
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

    /** The database holds stored values, and everything on this side model values. */
    const rowCodec = () =>
      createRowCodec(table, schema, getDatabase?.()?.codecs)

    async function read(options: ModelReadOptions) {
      const database = rowOperationsFor(module, getDatabase?.())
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
      const { encode, encodeConditions, decodeRow } = rowCodec()
      const { after, orderBy } = options
      const where = scoped(options.where)
      const rows = await database.findMany(table, {
        ...options,
        ...(where && { where: encodeConditions(where) }),
        ...(after &&
          orderBy && {
            after: after.map(
              (value, index) => encode(orderBy[index][0], value) as ScalarValue
            ) as [ScalarValue],
          }),
      })
      return z
        .array(projection)
        .parseAsync(
          z.array(z.record(z.string(), z.unknown())).parse(rows).map(decodeRow)
        )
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
      const { encode } = rowCodec()
      const result = page(rows, pagination.limit, (row) =>
        cursorPositionSchema.parse([
          encode(sortColumn, row[sortColumn]),
          row[key],
        ])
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
      { select, where = [] }: { select: Fields; where?: Where<Schema> }
    ) {
      const [row] = await read(
        optionsSchema.parse({
          select,
          where: [[primaryKey.column, id], ...conditions.parse(where)],
          limit: 1,
        })
      )
      return (row as Selected<Schema, Fields> | undefined) ?? null
    }

    function writableDatabase() {
      const database = rowOperationsFor(module, getDatabase?.())
      if (!database?.insert || !database.update || !database.delete) {
        throw new Error(
          `Model ${table} requires a database with model write support`
        )
      }
      return database as Required<RowOperations>
    }
    const keySchema = schema.shape[primaryKey.column]
    const hasColumn = (name: string) => Object.hasOwn(schema.shape, name)

    async function create(values: Record<string, unknown>) {
      const now = new Date().toISOString()
      const row = await schema.parseAsync({
        ...(createId && values[primaryKey.column] === undefined
          ? { [primaryKey.column]: createId() }
          : {}),
        ...(hasColumn("createdAt") ? { createdAt: now } : {}),
        ...(hasColumn("updatedAt") ? { updatedAt: now } : {}),
        ...values,
        // A row always lands in the current tenant, whatever the caller passed.
        ...(tenantOwned ? { [tenantColumn]: scoped([])?.[0]?.[1] } : {}),
      })
      await writableDatabase().insert(table, rowCodec().encodeRow(row))
      return row as z.output<Schema>
    }

    function keyConditions(id: string | number, where: unknown = []) {
      const key = cursorValueSchema.parse(keySchema.parse(id))
      return scoped([
        [primaryKey.column, key] as const,
        ...conditions.parse(where),
      ]) as Conditions
    }

    async function update(
      id: string | number,
      values: object,
      options?: { where?: Where<Schema> }
    ) {
      const supplied = {
        ...(hasColumn("updatedAt")
          ? { updatedAt: new Date().toISOString() }
          : {}),
        ...values,
      }
      const parsed = await z
        .strictObject(
          Object.fromEntries(
            Object.entries(schema.shape)
              // A row's tenant never changes.
              .filter(
                ([name]) =>
                  name !== primaryKey.column &&
                  !(tenantOwned && name === tenantColumn)
              )
              .map(([name, field]) => [name, field.optional()])
          )
        )
        .parseAsync(supplied)
      // Zod fills in column defaults for absent fields, which an update must not write.
      const changes = Object.fromEntries(
        Object.entries(parsed).filter(
          ([name, value]) =>
            Object.hasOwn(supplied, name) && value !== undefined
        )
      )
      const { encodeConditions, encodeRow } = rowCodec()
      const count = await writableDatabase().update(
        table,
        encodeConditions(keyConditions(id, options?.where)),
        encodeRow(changes)
      )
      return count > 0
    }

    async function remove(
      id: string | number,
      options?: { where?: Where<Schema> }
    ) {
      const count = await writableDatabase().delete(
        table,
        rowCodec().encodeConditions(keyConditions(id, options?.where))
      )
      return count > 0
    }

    return { findById, findMany, create, update, delete: remove }
  }
}
