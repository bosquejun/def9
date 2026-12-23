import type { MigrationProvider } from "@def9/core/migrations"
import type { Kysely } from "kysely"
import { Migrator, type MigratorProps } from "kysely/migration"

export type MigrationTables = Pick<
  MigratorProps,
  "migrationTableName" | "migrationLockTableName"
>

/** Postgres shortens longer names without saying so, and then can't find them. */
const longestName = 63

function createMigrator<Database>(
  db: Kysely<Database>,
  provider: MigrationProvider,
  tables?: MigrationTables
) {
  for (const name of Object.values(tables ?? {})) {
    if (Buffer.byteLength(name) > longestName)
      throw new Error(
        `Postgres allows ${longestName} bytes in a table name, and ${name} has more. Give the module a shorter ID.`
      )
  }
  return new Migrator({ ...tables, db, provider })
}

/** Names the provider's migrations the ledger doesn't record, without writing. */
export async function pendingMigrations<Database>(
  db: Kysely<Database>,
  provider: MigrationProvider,
  tables?: MigrationTables
) {
  const migrations = await createMigrator(db, provider, tables).getMigrations()
  return migrations
    .filter(({ executedAt }) => !executedAt)
    .map(({ name }) => name)
}

/** Applies pending migrations in one transaction, which Kysely locks against other instances. */
export async function migrateToLatest<Database>(
  db: Kysely<Database>,
  provider: MigrationProvider,
  tables?: MigrationTables
) {
  const outcome = await createMigrator(db, provider, tables).migrateToLatest()
  if (!("error" in outcome)) return
  const failed = outcome.results?.find(({ status }) => status === "Error")
  throw failed
    ? new Error(`Migration ${failed.migrationName} failed`, {
        cause: outcome.error,
      })
    : outcome.error
}
