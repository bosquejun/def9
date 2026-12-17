import type { DatabaseSync } from "node:sqlite"

import type { Kysely } from "kysely"

/**
 * Runs the callback in a write transaction. Kysely gives SQLite's one
 * connection to one caller at a time, so every other query waits.
 */
export async function runTransaction<Database, Result>(
  db: Kysely<Database>,
  database: DatabaseSync,
  run: (connection: Kysely<Database>) => Promise<Result>
) {
  return db.connection().execute(async (connection) => {
    // Reserves the writer first, so another process can't change what the
    // transaction has read before it writes.
    database.exec("BEGIN IMMEDIATE")
    try {
      const result = await run(connection)
      database.exec("COMMIT")
      return result
    } catch (error) {
      // SQLite has already rolled back after some errors, such as a full disk.
      if (database.isTransaction) database.exec("ROLLBACK")
      throw error
    }
  })
}
