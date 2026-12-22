import { DatabaseSync, type SQLInputValue } from "node:sqlite"

import type { Conditions, ModelReadOptions } from "@def9/core/adapters"
import type { MigrationProvider } from "@def9/core/migrations"
import { Kysely, SqliteDialect } from "kysely"
import { z } from "zod"

import {
  migrateToLatest,
  pendingMigrations,
  type MigrationTables,
} from "./migrations.ts"
import { describeTables } from "./tables.ts"
import { sqliteCodecs } from "./codecs.ts"
import { findRows } from "./reads.ts"
import { runTransaction } from "./transactions.ts"
import { deleteRows, insertRow, updateRows } from "./writes.ts"

/** The reads and writes Def9 makes, on the connection or a transaction. */
function rowOperations<Database>(db: Kysely<Database>) {
  return {
    findMany: (table: string, options: ModelReadOptions) =>
      findRows(db, table, options),
    insert: (table: string, row: Record<string, unknown>) =>
      insertRow(db, table, row),
    update: (
      table: string,
      where: Conditions,
      values: Record<string, unknown>
    ) => updateRows(db, table, where, values),
    delete: (table: string, where: Conditions) => deleteRows(db, table, where),
  }
}
type RowOperations = ReturnType<typeof rowOperations>

export function openSqlite<Database>(filename: string) {
  const database = new DatabaseSync(z.string().min(1).parse(filename), {
    timeout: 5000,
  })
  const db = new Kysely<Database>({
    dialect: new SqliteDialect({
      database: {
        close: () => database.close(),
        prepare(sql) {
          const statement = database.prepare(sql)
          return {
            reader: statement.columns().length > 0,
            // Kysely's driver accepts unknown parameters. Node validates bindings.
            all: (values) =>
              statement.all(...(values as readonly SQLInputValue[])),
            run: (values) =>
              statement.run(...(values as readonly SQLInputValue[])),
            iterate: (values) =>
              statement.iterate(...(values as readonly SQLInputValue[])),
          }
        },
      },
    }),
  })

  return {
    db,
    codecs: sqliteCodecs,
    ping() {
      // Reads the file's header, which a constant query would not.
      database.prepare("pragma schema_version").get()
    },
    ...rowOperations(db),
    transaction(run: (rows: RowOperations) => Promise<void>) {
      return runTransaction(db, database, (connection) =>
        run(rowOperations(connection))
      )
    },
    migrate(provider: MigrationProvider, tables?: MigrationTables) {
      return migrateToLatest(db, database, provider, tables)
    },
    describeTables: () => describeTables(database),
    pendingMigrations(provider: MigrationProvider, tables?: MigrationTables) {
      return pendingMigrations(db, provider, tables)
    },
    async close() {
      await db.destroy()
      if (database.isOpen) {
        database.close()
      }
    },
  }
}
