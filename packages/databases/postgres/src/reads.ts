import type { ModelReadOptions } from "@def9/core/adapters"
import { sql, type Kysely } from "kysely"

import { conditionFilters } from "./conditions.ts"

/** Says which columns of a table can be null. */
export type NullableColumns = <Database>(
  db: Kysely<Database>,
  table: string
) => Promise<(column: string) => boolean>

/** Reads model rows with the columns, filter, ordering, cursor, and limit Def9 resolved. */
export async function findRows<Database>(
  db: Kysely<Database>,
  table: string,
  { select, orderBy, where, after, limit, contains, missing }: ModelReadOptions,
  nullable: NullableColumns
) {
  // Def9 has already checked these identifiers against the model schema.
  const fields = sql.join(select.map((column) => sql.id(column)))
  const canBeNull = orderBy?.length ? await nullable(db, table) : undefined
  // Nulls come first, as in SQLite. Say so only where there can be some,
  // because Postgres won't sort with an index that puts them last.
  const order = orderBy?.map(([column, direction]) => {
    const [way, nulls] =
      direction === "asc"
        ? [sql`asc`, sql` nulls first`]
        : [sql`desc`, sql` nulls last`]
    return sql`${sql.id(column)} ${way}${canBeNull?.(column) ? nulls : sql``}`
  })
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
