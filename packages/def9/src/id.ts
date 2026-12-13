import { nanoid } from "nanoid"
import { z } from "zod"

export const idPrefixSchema = z.string().regex(/^[a-z][a-z0-9]*$/)

export function id(prefix?: string) {
  if (prefix === undefined) {
    return z.nanoid()
  }
  return z.templateLiteral([`${idPrefixSchema.parse(prefix)}_`, z.nanoid()])
}

export function createId(prefix?: string) {
  const namespace =
    prefix === undefined ? "" : `${idPrefixSchema.parse(prefix)}_`
  return `${namespace}${nanoid()}`
}
