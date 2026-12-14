import { z } from "zod"

export type JsonSchema = z.core.JSONSchema.BaseSchema

export function jsonContent(schema: JsonSchema) {
  return { "application/json": { schema } }
}

/** Rewrites Zod's local $ref pointers to point under the given component. */
export function rebaseReferences(schema: JsonSchema | boolean, root: string) {
  if (typeof schema === "boolean") return
  // Zod's local pointers are relative to the generated schema.
  if (schema.$ref?.startsWith("#")) {
    schema.$ref = root + schema.$ref.slice(1)
  }
  for (const children of [
    schema.$defs,
    schema.properties,
    schema.patternProperties,
  ]) {
    for (const child of Object.values(children ?? {}))
      rebaseReferences(child, root)
  }
  for (const child of [
    ...(Array.isArray(schema.items) ? schema.items : [schema.items]),
    ...(schema.prefixItems ?? []),
    ...(schema.anyOf ?? []),
    ...(schema.allOf ?? []),
    ...(schema.oneOf ?? []),
    schema.additionalProperties,
    schema.propertyNames,
    schema.contentSchema,
    schema.not,
  ]) {
    if (child !== undefined) rebaseReferences(child, root)
  }
}

/** Returns the object schema a top-level $defs reference points to. */
export function objectShape(schema: JsonSchema) {
  const prefix = "#/$defs/"
  const ref = schema.$ref
  if (!ref?.startsWith(prefix)) return schema
  const name = ref
    .slice(prefix.length)
    .replaceAll("~1", "/")
    .replaceAll("~0", "~")
  return schema.$defs?.[name] ?? schema
}
