import { z, type ZodObject } from "zod"

/** A value the database can compare: what conditions and cursors are made of. */
export const scalarValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.date(),
])
export type ScalarValue = z.infer<typeof scalarValueSchema>

const conditionSchema = z
  .tuple([
    z.string(),
    z.union([
      scalarValueSchema,
      z.array(scalarValueSchema).nonempty().readonly(),
    ]),
  ])
  .readonly()
  .describe("A column and the value it must equal, or the values it may have.")

/** Conditions a row must meet together. An array value matches any of its members. */
export const conditionsSchema = z.array(conditionSchema).readonly()
export type Conditions = z.infer<typeof conditionsSchema>

/** The members of a field's type that a condition can compare. */
export type Comparable<Value> = Extract<Value, ScalarValue>

export type Condition<Schema extends ZodObject> = {
  [Name in Extract<keyof Schema["shape"], string>]: readonly [
    Name,
    (
      | Comparable<z.output<Schema>[Name]>
      | readonly Comparable<z.output<Schema>[Name]>[]
    ),
  ]
}[Extract<keyof Schema["shape"], string>]

/** Accepts one condition or a list, and checks each column and value against the model schema. */
export function modelConditions(schema: ZodObject) {
  return z
    .union([
      conditionSchema.transform((condition) => [condition]),
      conditionsSchema,
    ])
    .refine(
      (conditions) =>
        conditions.every(
          ([name, value]) =>
            Object.hasOwn(schema.shape, name) &&
            [value]
              .flat()
              .every((item) => schema.shape[name].safeParse(item).success)
        ),
      "Expected declared columns and values matching the model column schema"
    )
}
