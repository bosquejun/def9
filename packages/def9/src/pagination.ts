import { z } from "zod"

export const cursorValueSchema = z.union([z.string(), z.number()])
export const cursorPositionSchema = z.tuple([
  cursorValueSchema,
  z.string().min(1),
])
type CursorPosition = z.output<typeof cursorPositionSchema>
const limitSchema = z.int().min(1).max(100)

export const paginationFields = {
  limit: z
    .union([limitSchema, z.string().regex(/^\d+$/)])
    .transform(Number)
    .pipe(limitSchema)
    .default(20)
    .describe("Page size. Defaults to 20 and accepts at most 100."),
  cursor: z
    .base64url()
    .transform((value, context): unknown => {
      try {
        const base64 = value.replaceAll("-", "+").replaceAll("_", "/")
        const bytes = Uint8Array.from(atob(base64), (byte) =>
          byte.charCodeAt(0)
        )
        return JSON.parse(
          new TextDecoder("utf-8", { fatal: true }).decode(bytes)
        )
      } catch {
        context.addIssue({
          code: "custom",
          message: "Invalid pagination cursor",
        })
        return z.NEVER
      }
    })
    .pipe(cursorPositionSchema)
    .optional()
    .describe("Opaque cursor returned by the previous page."),
}

export const paginationInputSchema = z.strictObject({
  limit: limitSchema,
  cursor: cursorPositionSchema.optional(),
})
type PaginationInput = z.output<typeof paginationInputSchema>

export function paginatedInput<
  Shape extends z.core.$ZodShape,
  Config extends z.core.$ZodObjectConfig,
>(input: z.ZodObject<Shape, Config>) {
  // query() has checked that the pagination fields are absent from the shape.
  const fields = paginationFields as Parameters<
    typeof input.safeExtend<typeof paginationFields>
  >[0]
  return input
    .safeExtend<typeof paginationFields>(fields)
    .transform(({ limit, cursor, ...fields }) => ({
      ...fields,
      pagination: { limit, cursor } as PaginationInput,
    }))
}

export const paginationMetaSchema = z.strictObject({
  nextCursor: z.string().nullable(),
  hasMore: z.boolean(),
  total: z.int().nonnegative().optional(),
})

function encodeCursor(position: CursorPosition) {
  const json = JSON.stringify(cursorPositionSchema.parse(position))
  const bytes = new TextEncoder().encode(json)
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")
}

export class Page<Data> {
  constructor(
    readonly data: Data,
    readonly pagination: z.output<typeof paginationMetaSchema>
  ) {}
}

/** Builds a page from ordered rows fetched with a one-row lookahead. */
export function page<Row>(
  rows: readonly Row[],
  limit: number,
  position: (row: Row) => CursorPosition
) {
  const size = limitSchema.parse(limit)
  const data = rows.slice(0, size)
  const hasMore = rows.length > size
  return new Page(data, {
    nextCursor: hasMore ? encodeCursor(position(data[size - 1]!)) : null,
    hasMore,
  })
}
