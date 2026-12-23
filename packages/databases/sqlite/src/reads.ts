import type { ModelReadOptions } from "@def9/core/adapters"
import { sql, type Kysely } from "kysely"

import { conditionFilters } from "./conditions.ts"

/** Reads model rows with the columns, filter, ordering, cursor, and limit Def9 resolved. */
export async function findRows<Database>(
  db: Kysely<Database>,
  table: string,
  { select, orderBy, where, after, limit, contains, missing }: ModelReadOptions
) {
  // Def9 has already checked these identifiers against the model schema.
  const fields = sql.join(select.map((column) => sql.id(column)))
  const order = orderBy?.map(
    ([column, direction]) =>
      sql`${sql.id(column)} ${direction === "asc" ? sql`asc` : sql`desc`}`
  )
  const ordering = order?.length ? sql` order by ${sql.join(order)}` : sql``
  const filters = conditionFilters(where ?? [])
  if (contains) {
    const [column, value] = contains
    const pattern = `%${value.replace(/[\\%_]/g, "\\$&")}%`
    filters.push(sql`${sql.id(column)} like ${pattern} escape ${sql.lit("\\")}`)
  }
  if (missing) filters.push(sql`${sql.id(missing)} is null`)
  if (after && orderBy) {
    // A tie on one column compares the next column in its own direction.
    const cursorFilter = orderBy.reduceRight<
      ReturnType<typeof sql> | undefined
    >((tie, [column, direction], index) => {
      const field = sql.id(column)
      const operator = direction === "asc" ? sql`>` : sql`<`
      const value = after[index]
      const comparison = sql`${field} ${operator} ${value}`
      return tie
        ? sql`(${comparison} or (${field} = ${value} and ${tie}))`
        : comparison
    }, undefined)
    if (cursorFilter) filters.push(cursorFilter)
  }
  const filter = filters.length
    ? sql` where ${sql.join(filters, sql` and `)}`
    : sql``
  const rowLimit = limit === undefined ? sql`` : sql` limit ${limit}`
  const result =
    await sql`select ${fields} from ${sql.id(table)}${filter}${ordering}${rowLimit}`.execute(
      db
    )
  return result.rows
}
