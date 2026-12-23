import type { MigrationProvider } from "@def9/core/migrations"
import { sql, type Kysely } from "kysely"

import { postgresCodecs } from "./codecs.ts"
import { openKysely } from "./dialect.ts"
import {
  migrateToLatest,
  pendingMigrations,
  type MigrationTables,
} from "./migrations.ts"
import { createNullableColumns, describeTables } from "./tables.ts"
import { isolatedRows } from "./transactions.ts"

/** Wraps an open Kysely in the operations Def9 needs. */
function connect<Database>(db: Kysely<Database>, maxConnections: number) {
  const { nullable, forget } = createNullableColumns()
  return {
    db,
    codecs: postgresCodecs,
    async ping() {
      await sql`select 1`.execute(db)
    },
    ...isolatedRows(db, nullable, maxConnections),
    describeTables: () => describeTables(db),
    async migrate(provider: MigrationProvider, tables?: MigrationTables) {
      await migrateToLatest(db, provider, tables)
      forget()
    },
    pendingMigrations: (
      provider: MigrationProvider,
      tables?: MigrationTables
    ) => pendingMigrations(db, provider, tables),
    close: () => db.destroy(),
  }
}

export async function openPostgres<Database>(url: string, max: number) {
  const connection = connect(openKysely<Database>(url, { max }), max)
  try {
    await connection.ping()
  } catch (cause) {
    await connection.close()
    throw new Error(
      "Could not connect to Postgres. Check DEF9_POSTGRES_URL and that the server is running.",
      { cause }
    )
  }
  return connection
}

/** Opens a connection that sees only its own temporary tables. */
export const openTemporary = (url: string) =>
  connect(openKysely<unknown>(url, { max: 1, temporary: true }), 1)
