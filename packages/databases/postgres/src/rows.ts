import {
  UniqueConflictError,
  type Conditions,
  type ModelReadOptions,
} from "@def9/core/adapters"
import { sql, type Kysely } from "kysely"

import { isConflict, refusedWrite } from "./errors.ts"
import { findRows, type NullableColumns } from "./reads.ts"
import { deleteRows, insertRow, updateRows, type Write } from "./writes.ts"

/** The operations Def9 needs, from one way to read and one way to write. */
export function rowOperations(
  findMany: (table: string, options: ModelReadOptions) => Promise<unknown>,
  write: (write: Write) => Promise<number>
) {
  return {
    findMany,
    insert: (table: string, row: Record<string, unknown>) =>
      write(insertRow(table, row)),
    async update(
      table: string,
      where: Conditions,
      values: Record<string, unknown>
    ) {
      const update = updateRows(table, where, values)
      return update ? write(update) : 0
    },
    delete: (table: string, where: Conditions) =>
      write(deleteRows(table, where)),
  }
}
export type RowOperations = ReturnType<typeof rowOperations>

export async function execute<Database>(
  db: Kysely<Database>,
  { statement }: Write
) {
  const { numAffectedRows } = await statement.execute(db)
  return Number(numAffectedRows ?? 0)
}

/** Whether the transaction can see a row that has the values a write repeats. */
async function seesDuplicate<Database>(
  db: Kysely<Database>,
  { table, valueOf }: Write,
  columns: readonly string[]
) {
  const filters = columns.flatMap((column) => {
    const value = valueOf(column)
    return value ? [sql`${sql.id(column)} = ${value}`] : []
  })
  // Without every value there is nothing to look for, so take its word.
  if (!columns.length || filters.length < columns.length) return true
  const { rows } =
    await sql`select 1 from ${sql.id(table)} where ${sql.join(filters, sql` and `)} limit 1`.execute(
      db
    )
  return rows.length > 0
}

/**
 * The operations of one transaction. `lost()` gives the reason once it can't
 * commit because of another transaction, even if the module caught the error.
 */
export function transactionRows<Database>(
  db: Kysely<Database>,
  nullable: NullableColumns
) {
  let conflict: unknown
  let last: Promise<unknown> = Promise.resolve()

  /** Runs one call at a time, since they share savepoints on one connection. */
  function inOrder<Result>(run: () => Promise<Result>) {
    const result = last.then(async () => {
      if (conflict) throw conflict
      try {
        return await run()
      } catch (error) {
        if (isConflict(error)) conflict = error
        throw error
      }
    })
    last = result.catch(() => {})
    return result
  }

  /** Postgres cancels the whole transaction after a refused write, unless it can go back to a savepoint. */
  async function write(write: Write) {
    await sql`savepoint def9_write`.execute(db)
    try {
      const changed = await execute(db, write)
      await sql`release savepoint def9_write`.execute(db)
      return changed
    } catch (error) {
      if (isConflict(error)) throw error
      await sql`rollback to savepoint def9_write`.execute(db)
      await sql`release savepoint def9_write`.execute(db)
      const refused = await refusedWrite(db, write.table, error)
      // Someone stored the duplicate after this transaction started. A module
      // that looks for it now finds nothing, so start again and let it.
      if (
        refused instanceof UniqueConflictError &&
        !(await seesDuplicate(db, write, refused.columns))
      )
        conflict = refused
      throw refused
    }
  }

  return {
    lost: () => conflict,
    rows: rowOperations(
      (table, options) => inOrder(() => findRows(db, table, options, nullable)),
      (statement) => inOrder(() => write(statement))
    ),
  }
}
