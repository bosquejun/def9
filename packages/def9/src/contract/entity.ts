import { z, ZodObject, ZodType } from "zod"

import { id, idPrefixSchema } from "../data/id.ts"

export const fieldShapeSchema = z.record(z.string(), z.instanceof(ZodType))

export const entityTimestampFields = {
  createdAt: z.iso
    .datetime()
    .describe("UTC timestamp when the record was created."),
  updatedAt: z.iso
    .datetime()
    .describe("UTC timestamp when the record was last updated."),
}

const entityOptionsSchema = z.strictObject({
  schema: fieldShapeSchema.superRefine((shape, context) => {
    for (const name of ["id", ...Object.keys(entityTimestampFields)]) {
      if (Object.hasOwn(shape, name)) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: `Def9 reserves ${name} as an entity field`,
        })
      }
    }
  }),
  idPrefix: idPrefixSchema.optional(),
})
type EntityOptions = z.input<typeof entityOptionsSchema>

export const entityRegistry = z.registry<{ idPrefix?: string }>()
export const entitySchema = z
  .instanceof(ZodObject)
  .refine(
    (schema) => entityRegistry.has(schema),
    "Expected an entity schema returned by defineEntity()"
  )

/** Defines a public record schema with a NanoID and UTC timestamps. */
export function defineEntity<const Shape extends EntityOptions["schema"]>(
  definition: Omit<EntityOptions, "schema"> & { schema: Shape }
) {
  const { schema, idPrefix } = entityOptionsSchema.parse(definition)
  return z
    .object({
      ...(schema as Shape),
      id: id(idPrefix),
      ...entityTimestampFields,
    })
    .register(entityRegistry, { idPrefix })
}
