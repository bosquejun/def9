import type { Conditions } from "@def9/core/adapters"
import { sql, type RawBuilder } from "kysely"

import { writeFilter } from "./conditions.ts"

// Def9 has already checked these identifiers and values against the model schema.

/** One write to a model's table. */
export type Write = {
  table: string
  statement: RawBuilder<unknown>
  /** What the write puts in a column, as far as it can tell. */
  valueOf(column: string): RawBuilder<unknown> | undefined
}

/** Inserts one model row. */
export function insertRow(table: string, row: Record<string, unknown>): Write {
  const columns = Object.keys(row)
  return {
    table,
    statement: sql`insert into ${sql.id(table)} (${sql.join(
      columns.map((column) => sql.id(column))
    )}) values (${sql.join(columns.map((column) => sql`${row[column]}`))})`,
    valueOf: (column) =>
      Object.hasOwn(row, column) ? sql`${row[column]}` : undefined,
  }
}

/** Updates the given columns of the rows meeting every condition. */
export function updateRows(
  table: string,
  where: Conditions,
  values: Record<string, unknown>
): Write | undefined {
  const assignments = Object.entries(values).map(
    ([name, next]) => sql`${sql.id(name)} = ${next}`
  )
  if (!assignments.length) return undefined
  const filter = writeFilter(where)
  return {
    table,
    statement: sql`update ${sql.id(table)} set ${sql.join(
      assignments
    )} where ${filter}`,
    valueOf: (column) =>
      Object.hasOwn(values, column)
        ? sql`${values[column]}`
        : sql`(select ${sql.id(column)} from ${sql.id(table)} where ${filter} limit 1)`,
  }
}

/** Deletes the rows meeting every condition. */
export function deleteRows(table: string, where: Conditions): Write {
  return {
    table,
    statement: sql`delete from ${sql.id(table)} where ${writeFilter(where)}`,
    valueOf: () => undefined,
  }
}
