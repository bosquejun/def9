import type { DatabaseSync } from "node:sqlite"

import type { MigrationProvider } from "@def9/core/migrations"
import type { Kysely } from "kysely"
import { Migrator, type MigratorProps } from "kysely/migration"

export type MigrationTables = Pick<
  MigratorProps,
  "migrationTableName" | "migrationLockTableName"
>

/** Names the provider's migrations the ledger doesn't record, without writing. */
export async function pendingMigrations<Database>(
  db: Kysely<Database>,
  provider: MigrationProvider,
  tables?: MigrationTables
) {
  const migrations = await new Migrator({
    ...tables,
    db,
    provider,
  }).getMigrations()
  return migrations
    .filter(({ executedAt }) => !executedAt)
    .map(({ name }) => name)
}

/** Applies pending migrations inside one SQLite write transaction. */
export async function migrateToLatest<Database>(
  db: Kysely<Database>,
  database: DatabaseSync,
  provider: MigrationProvider,
  tables?: MigrationTables
) {
  await db.connection().execute(async (connection) => {
    // The SQLite dialect leaves DDL transactions to the caller.
    // Reserve the writer before Kysely checks migration history.
    database.exec("BEGIN IMMEDIATE")
    try {
      const outcome = await new Migrator({
        ...tables,
        db: connection,
        provider,
      }).migrateToLatest()
      if ("error" in outcome) {
        const failed = outcome.results?.find(({ status }) => status === "Error")
        if (failed) {
          throw new Error(`Migration ${failed.migrationName} failed`, {
            cause: outcome.error,
          })
        }
        throw outcome.error
      }
      database.exec("COMMIT")
    } catch (error) {
      if (database.isTransaction) database.exec("ROLLBACK")
      throw error
    }
  })
}
