import { UniqueConflictError, type Conditions } from "def9/adapters"
import { sql, type Kysely } from "kysely"

import { writeFilter } from "./conditions.ts"

// Def9 has already checked these identifiers and values against the model schema.

/** SQLite's extended result codes for a duplicate primary key or unique value. */
const uniqueResultCodes: unknown[] = [1555, 2067]

/** Runs a write, reporting a duplicate value in the terms every adapter shares. */
async function write<Result>(table: string, run: () => Promise<Result>) {
  try {
    return await run()
  } catch (error) {
    if (
      error instanceof Error &&
      "errcode" in error &&
      uniqueResultCodes.includes(error.errcode)
    ) {
      throw new UniqueConflictError(table, { cause: error })
    }
    throw error
  }
}

/** Inserts one model row. */
export async function insertRow<Database>(
  db: Kysely<Database>,
  table: string,
  row: Record<string, unknown>
) {
  const columns = Object.keys(row)
  const statement = sql`insert into ${sql.id(table)} (${sql.join(
    columns.map((column) => sql.id(column))
  )}) values (${sql.join(columns.map((column) => sql`${row[column]}`))})`
  await write(table, () => statement.execute(db))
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
  const statement = sql`update ${sql.id(table)} set ${sql.join(
    assignments
  )} where ${writeFilter(where)}`
  const result = await write(table, () => statement.execute(db))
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
