import { z } from "zod"

export type Row = Record<string, unknown> & { id: string }

export function caption(name: string) {
  if (name === "id") return "ID"
  const spaced = name.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ")
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

function describe(schema: z.ZodType) {
  let field = schema
  let nullable = false
  let optional = false
  while (
    field instanceof z.ZodOptional ||
    field instanceof z.ZodDefault ||
    field instanceof z.ZodPrefault ||
    field instanceof z.ZodNullable
  ) {
    if (field instanceof z.ZodNullable) nullable = true
    else optional = true
    field = field.unwrap() as z.ZodType
  }
  return { type: field.type, nullable, optional }
}

export function fieldsFor(schema: z.ZodType) {
  if (!(schema instanceof z.ZodObject)) return []
  return Object.entries(schema.shape)
    .filter(([name]) => name !== "id")
    .map(([name, s]) => ({ name, ...describe(s as z.ZodType) }))
}

export function writable(schema: z.ZodType) {
  const fields = fieldsFor(schema)
  return (
    fields.length > 0 &&
    fields.every(({ type }) => ["string", "number", "boolean"].includes(type))
  )
}

/** Keep omitted defaults on create and send only changed fields on PATCH. */
export function resourceInput(schema: z.ZodType, values: FormData, row?: Row) {
  const input: Record<string, unknown> = row ? { id: row.id } : {}
  for (const { name, type, nullable, optional } of fieldsFor(schema)) {
    const raw = values.get(name)
    if (typeof raw !== "string") continue
    if (row && raw === String(row[name] ?? "")) continue
    if (!row && optional && raw === "") continue
    if (raw === "" && nullable) input[name] = null
    else if (type === "boolean") input[name] = raw === "true"
    else if (type === "number") input[name] = raw === "" ? null : Number(raw)
    else input[name] = raw
  }
  return input
}
