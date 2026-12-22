import { z } from "zod"

export type Row = Record<string, unknown> & { id: string }

export function caption(name: string) {
  if (name === "id") return "ID"
  const spaced = name.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ")
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/** A value as people read it, on a record's page and in a select. */
export function display(value: unknown) {
  if (value == null || value === "") return "—"
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}

/** The values a field picks from, or undefined if people type its value. */
function optionsOf(field: z.ZodType) {
  if (field instanceof z.ZodBoolean) return [true, false]
  if (field instanceof z.ZodEnum) return field.options
  return undefined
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
  return { type: field.type, options: optionsOf(field), nullable, optional }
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
    fields.every(
      ({ type, options }) => options || type === "string" || type === "number"
    )
  )
}

/**
 * An option as form data. JSON keeps its type, so 1 and "1" stay apart, and an
 * empty string is left to mean that nothing is chosen.
 */
export function optionValue(option: unknown) {
  return option == null ? "" : JSON.stringify(option)
}

/** Keep omitted defaults on create and send only changed fields on PATCH. */
export function resourceInput(schema: z.ZodType, values: FormData, row?: Row) {
  const input: Record<string, unknown> = row ? { id: row.id } : {}
  for (const field of fieldsFor(schema)) {
    const { name, type, options, nullable, optional } = field
    const raw = values.get(name)
    if (typeof raw !== "string") continue
    const saved = row?.[name]
    if (row && raw === (options ? optionValue(saved) : String(saved ?? "")))
      continue
    if (!row && optional && raw === "") continue
    if (raw === "" && nullable) input[name] = null
    else if (options) {
      // Left out when nothing is chosen, so the schema says what is missing.
      if (raw !== "") input[name] = JSON.parse(raw)
    } else if (type === "number") input[name] = raw === "" ? null : Number(raw)
    else input[name] = raw
  }
  return input
}
