import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"

import type {
  DatabaseProvider,
  MigrationProvider,
  ModelReadOptions,
} from "def9"
import { Kysely, sql, SqliteDialect } from "kysely"
import { Migrator, type MigratorProps } from "kysely/migration"
import { z } from "zod"

const sqliteConnectionSchema = z.object({ db: z.instanceof(Kysely) })
const sqliteOptionsSchema = z.strictObject({
  filename: z.string().min(1),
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
  options: z.input<typeof sqliteOptionsSchema>
) {
  const { filename, migrations } = sqliteOptionsSchema.parse(options)
  return {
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
  options: z.input<typeof sqliteOptionsSchema>
): DatabaseProvider {
  return sqliteDatabase(options)
}

export function sqliteDb<Database>(connection: unknown): Kysely<Database> {
  const { db } = sqliteConnectionSchema.parse(connection)
  return db as Kysely<Database>
}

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
    async findMany(
      table: string,
      { select, orderBy, where, after, limit }: ModelReadOptions
    ) {
      // Def9 has already checked these identifiers against the model schema.
      const fields = sql.join(select.map((column) => sql.id(column)))
      const order = orderBy?.map(
        ([column, direction]) =>
          sql`${sql.id(column)} ${direction === "asc" ? sql`asc` : sql`desc`}`
      )
      const ordering = order?.length ? sql` order by ${sql.join(order)}` : sql``
      const filters = []
      if (where) {
        filters.push(sql`${sql.id(where[0])} = ${where[1]}`)
      }
      if (after && orderBy) {
        // A tie on one column compares the next column in its own direction.
        const cursorFilter = orderBy.reduceRight<
          ReturnType<typeof sql> | undefined
        >((tie, [column, direction], index) => {
          const field = sql.id(column)
          const operator = direction === "asc" ? sql`>` : sql`<`
          const value = after[index]
          const comparison = sql`${field} ${operator} ${value}`
          return tie
            ? sql`(${comparison} or (${field} = ${value} and ${tie}))`
            : comparison
        }, undefined)
        if (cursorFilter) filters.push(cursorFilter)
      }
      const filter = filters.length
        ? sql` where ${sql.join(filters, sql` and `)}`
        : sql``
      const rowLimit = limit === undefined ? sql`` : sql` limit ${limit}`
      const result =
        await sql`select ${fields} from ${sql.id(table)}${filter}${ordering}${rowLimit}`.execute(
          db
        )
      return result.rows
    },
    async migrate(
      provider: MigrationProvider,
      tables?: Pick<
        MigratorProps,
        "migrationTableName" | "migrationLockTableName"
      >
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
            const failed = outcome.results?.find(
              ({ status }) => status === "Error"
            )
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
    },
    async close() {
      await db.destroy()
      if (database.isOpen) {
        database.close()
      }
    },
  }
}
