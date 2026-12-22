import { mkdirSync } from "node:fs"
import { dirname } from "node:path"

import { defineEnv } from "@def9/core"
import type { DatabaseProvider } from "@def9/core/adapters"
import type { MigrationProvider } from "@def9/core/migrations"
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
    .optional()
    .describe(
      "Kysely migration provider that Def9 runs before any module's migrations, in a ledger of its own."
    ),
})

export function sqliteDatabase<Database = unknown>(
  options: z.input<typeof sqliteOptionsSchema> = {}
) {
  const { filename, migrations } = sqliteOptionsSchema.parse(options)
  return {
    env: sqliteEnv,
    ...(migrations && { migrations }),
    openTemporary: async () => openSqlite(":memory:"),
    async open() {
      mkdirSync(dirname(filename), { recursive: true })
      return openSqlite<Database>(filename)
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
