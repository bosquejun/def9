import type { Conditions } from "def9/adapters"
import { sql, type Kysely } from "kysely"

import { writeFilter } from "./conditions.ts"

// Def9 has already checked these identifiers and values against the model schema.

/** Inserts one model row. */
export async function insertRow<Database>(
  db: Kysely<Database>,
  table: string,
  row: Record<string, unknown>
) {
  const columns = Object.keys(row)
  await sql`insert into ${sql.id(table)} (${sql.join(
    columns.map((column) => sql.id(column))
  )}) values (${sql.join(columns.map((column) => sql`${row[column]}`))})`.execute(
    db
  )
}

/** Updates the given columns of the rows meeting every condition. */
export async function updateRows<Database>(
  db: Kysely<Database>,
  table: string,
  where: Conditions,
  values: Record<string, unknown>
) {
  const assignments = Object.entries(values).map(
    ([name, next]) => sql`${sql.id(name)} = ${next}`
  )
  if (!assignments.length) return 0
  const result = await sql`update ${sql.id(table)} set ${sql.join(
    assignments
  )} where ${writeFilter(where)}`.execute(db)
  return Number(result.numAffectedRows ?? 0)
}

/** Deletes the rows meeting every condition. */
export async function deleteRows<Database>(
  db: Kysely<Database>,
  table: string,
  where: Conditions
) {
  const result =
    await sql`delete from ${sql.id(table)} where ${writeFilter(where)}`.execute(
      db
    )
  return Number(result.numAffectedRows ?? 0)
}
