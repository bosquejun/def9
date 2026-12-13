import { nanoid } from "nanoid"
import { z } from "zod"

export const idPrefixSchema = z
  .string()
  .regex(/^[a-z][a-z0-9]*$/)
  .describe(
    "NanoID prefix consisting of a lowercase letter followed by optional lowercase letters or digits."
  )

/** Creates a Zod schema for a NanoID, optionally requiring the given prefix. */
export function id(prefix?: string) {
  if (prefix === undefined) {
    return z.nanoid().describe("NanoID without a prefix.")
  }
  return z
    .templateLiteral([`${idPrefixSchema.parse(prefix)}_`, z.nanoid()])
    .describe(`NanoID with the ${prefix}_ prefix.`)
}

/** Generates a NanoID that matches the schema from `id()` with the same prefix. */
export function createId(prefix?: string) {
  const namespace =
    prefix === undefined ? "" : `${idPrefixSchema.parse(prefix)}_`
  return `${namespace}${nanoid()}`
}
