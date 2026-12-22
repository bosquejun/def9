import {
  ForeignKeyConflictError,
  UniqueConflictError,
  type Conditions,
} from "@def9/core/adapters"
import { sql, type Kysely } from "kysely"

import { writeFilter } from "./conditions.ts"

// Def9 has already checked these identifiers and values against the model schema.

/** SQLite's extended result codes for a duplicate primary key or unique value. */
const uniqueResultCodes: unknown[] = [1555, 2067]
/** A missing parent row, and a deletion refused by "restrict", which SQLite runs as a trigger. */
const foreignKeyResultCodes: unknown[] = [787, 1811]

/** Reads the columns from "UNIQUE constraint failed: posts.slug, posts.lang". */
function conflictingColumns(table: string, message: string) {
  const names = message.split("constraint failed: ")[1]?.split(", ") ?? []
  const prefix = `${table}.`
  // A conflict in another table, or on an expression, names no column of ours.
  return names.every((name) => name.startsWith(prefix))
    ? names.map((name) => name.slice(prefix.length))
    : []
}

/** Runs a write, reporting a refused value in the terms every adapter shares. */
async function write<Result>(table: string, run: () => Promise<Result>) {
  try {
    return await run()
  } catch (error) {
    if (error instanceof Error && "errcode" in error) {
      if (uniqueResultCodes.includes(error.errcode)) {
        throw new UniqueConflictError(table, {
          cause: error,
          columns: conflictingColumns(table, error.message),
        })
      }
      // An app's own trigger shares the second code, but not the message.
      if (
        foreignKeyResultCodes.includes(error.errcode) &&
        error.message.includes("FOREIGN KEY")
      ) {
        throw new ForeignKeyConflictError(table, { cause: error })
      }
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
  const statement = sql`delete from ${sql.id(table)} where ${writeFilter(where)}`
  const result = await write(table, () => statement.execute(db))
  return Number(result.numAffectedRows ?? 0)
}
