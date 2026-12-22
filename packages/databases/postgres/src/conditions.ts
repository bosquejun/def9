import type { Conditions } from "@def9/core/adapters"
import { sql } from "kysely"

/** Builds one SQL filter per condition. Def9 has already checked the column names. */
export function conditionFilters(conditions: Conditions) {
  return conditions.map(([column, value]) => {
    if (!Array.isArray(value)) return sql`${sql.id(column)} = ${value}`
    // Postgres has no empty list, unlike SQLite.
    if (!value.length) return sql`false`
    return sql`${sql.id(column)} in (${sql.join(value)})`
  })
}

/** Joins the conditions of a write, which must always name the rows it changes. */
export function writeFilter(conditions: Conditions) {
  if (!conditions.length) throw new Error("Expected a condition for the write")
  return sql.join(conditionFilters(conditions), sql` and `)
}
