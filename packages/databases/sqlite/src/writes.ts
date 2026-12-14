import { sql, type Kysely } from "kysely"

type Where = readonly [string, string | number]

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

/** Updates the given columns of the rows matching one column value. */
export async function updateRows<Database>(
  db: Kysely<Database>,
  table: string,
  [column, value]: Where,
  values: Record<string, unknown>
) {
  const assignments = Object.entries(values).map(
    ([name, next]) => sql`${sql.id(name)} = ${next}`
  )
  if (!assignments.length) return 0
  const result = await sql`update ${sql.id(table)} set ${sql.join(
    assignments
  )} where ${sql.id(column)} = ${value}`.execute(db)
  return Number(result.numAffectedRows ?? 0)
}

/** Deletes the rows matching one column value. */
export async function deleteRows<Database>(
  db: Kysely<Database>,
  table: string,
  [column, value]: Where
) {
  const result =
    await sql`delete from ${sql.id(table)} where ${sql.id(column)} = ${value}`.execute(
      db
    )
  return Number(result.numAffectedRows ?? 0)
}
