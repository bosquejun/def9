import { mkdirSync } from "node:fs"
import { dirname } from "node:path"

import { defineEnv } from "def9"
import type { DatabaseProvider } from "def9/adapters"
import type { MigrationProvider } from "def9/migrations"
import { Kysely } from "kysely"
import { z } from "zod"

import { openSqlite } from "./connection.ts"

/** Environment variables the SQLite provider reads. */
export const sqliteEnv = defineEnv({
  DEF9_SQLITE_PATH: z
    .string()
    .min(1)
    .optional()
    .describe(
      "SQLite database file, relative to the app's working directory. Defaults to .data/app.sqlite."
    ),
})

const sqliteConnectionSchema = z.object({ db: z.instanceof(Kysely) })
const sqliteOptionsSchema = z.strictObject({
  filename: z
    .string()
    .min(1)
    .default(() => sqliteEnv.values().DEF9_SQLITE_PATH ?? ".data/app.sqlite")
    .describe(
      "Database file, relative to the app's working directory. Defaults to DEF9_SQLITE_PATH, else .data/app.sqlite."
    ),
  migrations: z
    .custom<MigrationProvider>(
      (value) =>
        typeof value === "object" &&
        value !== null &&
        "getMigrations" in value &&
        typeof value.getMigrations === "function"
    )
    .optional(),
})

export function sqliteDatabase<Database = unknown>(
  options: z.input<typeof sqliteOptionsSchema> = {}
) {
  const { filename, migrations } = sqliteOptionsSchema.parse(options)
  return {
    env: sqliteEnv,
    async open() {
      mkdirSync(dirname(filename), { recursive: true })
      const storage = openSqlite<Database>(filename)
      if (!migrations) return storage

      try {
        await storage.migrate(migrations, {
          migrationTableName: "kysely_config_migration",
          migrationLockTableName: "kysely_config_migration_lock",
        })
      } catch (error) {
        await storage.close()
        throw error
      }
      return storage
    },
  }
}

export function sqlite(
  options: z.input<typeof sqliteOptionsSchema> = {}
): DatabaseProvider {
  return sqliteDatabase(options)
}

export function sqliteDb<Database>(connection: unknown): Kysely<Database> {
  const { db } = sqliteConnectionSchema.parse(connection)
  return db as Kysely<Database>
}
