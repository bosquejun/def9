import { z } from "zod"

/** The column a searchable model keeps its normalized text in. Def9 adds it. */
export const searchColumn = "searchText"

/** Letters that don't decompose into a plain letter and a mark. */
const plain: Record<string, string> = {
  ł: "l",
  ø: "o",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  đ: "d",
}

/** Lowercase, without accents, and with single spaces, so both sides compare. */
export function foldText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[łøßæœđ]/g, (letter) => plain[letter])
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * One row's searchable text. A newline separates the fields, and a folded term
 * never holds one, so no match runs from one field into the next.
 */
export function searchTextOf(
  fields: readonly string[],
  row: Record<string, unknown>
) {
  const values = z.array(z.string().nullish()).parse(fields.map((f) => row[f]))
  return values.flatMap((value) => (value ? [foldText(value)] : [])).join("\n")
}

/** The `search` input of a list operation. An empty one means no search. */
export const searchInput = z
  .string()
  .trim()
  .max(255)
  .optional()
  .transform((value) => value || undefined)
  .describe("Keeps records that hold this text, ignoring case and accents.")
