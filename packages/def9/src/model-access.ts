import { z, ZodObject } from "zod"

import type { DatabaseConnection } from "./providers.js"
import type { Module } from "./schemas.js"

const readOptionsSchema = z.strictObject({
  select: z.array(z.string()).nonempty().readonly(),
  orderBy: z
    .array(z.tuple([z.string(), z.enum(["asc", "desc"])]).readonly())
    .readonly()
    .optional(),
  limit: z.int().nonnegative().optional(),
})

export type ModelReadOptions = z.infer<typeof readOptionsSchema>

type Column<Schema extends ZodObject> = Extract<keyof Schema["shape"], string>
type ModelReference<Owner extends Module, Schema extends ZodObject> = {
  module: Owner
  table: string
  schema: Schema
}
type FindOptions<Schema extends ZodObject, Selection> = Omit<
  ModelReadOptions,
  "select" | "orderBy"
> & {
  select: Selection
  orderBy?: readonly (readonly [Column<Schema>, "asc" | "desc"])[]
}

export type ModelAccess<Owner extends Module> = <Schema extends ZodObject>(
  definition: ModelReference<Owner, Schema>
) => {
  findMany<
    const Selection extends readonly [Column<Schema>, ...Column<Schema>[]],
  >(
    options: FindOptions<Schema, Selection>
  ): Promise<
    Pick<z.output<Schema>, Selection[number] & keyof z.output<Schema>>[]
  >
}

const modelReferenceSchema = z.object({
  table: z.string().min(1),
  schema: z.instanceof(ZodObject),
})

export function createModelAccess(
  module: Module,
  getDatabase?: () => DatabaseConnection | undefined
): ModelAccess<Module> {
  return function model<Schema extends ZodObject>(
    definition: ModelReference<Module, Schema>
  ) {
    if (definition.module !== module) {
      throw new Error(`Module ${module.id} can only access its own models`)
    }
    const { table, schema } = modelReferenceSchema.parse(definition)
    const column = z
      .string()
      .refine((name) => Object.hasOwn(schema.shape, name), {
        message: `Expected a column declared by model ${table}`,
      })
    const optionsSchema = readOptionsSchema.extend({
      select: z.array(column).nonempty().readonly(),
      orderBy: z
        .array(z.tuple([column, z.enum(["asc", "desc"])]).readonly())
        .readonly()
        .optional(),
    })

    async function findMany<
      const Selection extends readonly [Column<Schema>, ...Column<Schema>[]],
    >(options: FindOptions<Schema, Selection>) {
      const parsed = optionsSchema.parse(options)
      const database = getDatabase?.()
      if (!database?.findMany) {
        throw new Error(
          `Model ${table} requires a database with model read support`
        )
      }
      const projection = z.object(
        Object.fromEntries(
          parsed.select.map((name) => [name, schema.shape[name]])
        )
      )
      const rows = await z
        .array(projection)
        .parseAsync(await database.findMany(table, parsed))
      // The projection validates every field against the selected Zod columns.
      return rows as Pick<
        z.output<Schema>,
        Selection[number] & keyof z.output<Schema>
      >[]
    }

    return { findMany }
  }
}
