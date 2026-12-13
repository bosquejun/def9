import { createHash } from "node:crypto"
import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"

import { createId, type DatabaseProvider, type ModelReadOptions } from "def9"
import { Kysely, sql, SqliteDialect } from "kysely"
import { z } from "zod"

const moduleIdSchema = z.string().regex(/^[a-zA-Z0-9_-]+$/)
const migrationSchema = z.strictObject({
  id: z.string().regex(/^\d{4}_[a-z][a-z0-9_]*$/),
  statements: z
    .array(
      z.object({
        sql: z.string().min(1),
        parameters: z
          .unknown()
          .pipe(
            z.array(z.union([z.string(), z.number(), z.null()])).readonly()
          ),
      })
    )
    .min(1)
    .readonly(),
})
const checksumSchema = z.object({ checksum: z.string() }).optional()
const migrationFileSchema = migrationSchema.omit({ id: true })
const sqliteConnectionSchema = z.object({ db: z.instanceof(Kysely) })
const sqliteOptionsSchema = z.strictObject({
  filename: z.string().min(1),
  migrations: z.record(moduleIdSchema, z.array(migrationSchema)).default({}),
})

export type SqliteMigration = z.input<typeof migrationSchema>

export function sqliteDatabase<Database = unknown>(
  options: z.input<typeof sqliteOptionsSchema>
) {
  const { filename, migrations } = sqliteOptionsSchema.parse(options)
  return {
    async open() {
      mkdirSync(dirname(filename), { recursive: true })
      const storage = openSqlite<Database>(filename)
      try {
        for (const [moduleId, definitions] of Object.entries(migrations)) {
          for (const definition of definitions) {
            storage.applyMigration(moduleId, definition)
          }
        }
        return storage
      } catch (error) {
        await storage.close()
        throw error
      }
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
  database.function("def9_nanoid", (prefix) =>
    createId(z.string().parse(prefix))
  )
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

  function applyMigration(moduleId: string, definition: SqliteMigration) {
    const module = moduleIdSchema.parse(moduleId)
    const { id, statements } = migrationSchema.parse(definition)
    const checksum = createHash("sha256")
      .update(JSON.stringify(statements))
      .digest("hex")

    database.exec("BEGIN EXCLUSIVE")
    try {
      database.exec(`
        CREATE TABLE IF NOT EXISTS def9_migrations (
          module TEXT NOT NULL,
          id TEXT NOT NULL,
          checksum TEXT NOT NULL,
          applied_at TEXT NOT NULL,
          PRIMARY KEY (module, id)
        )
      `)
      const applied = checksumSchema.parse(
        database
          .prepare(
            "SELECT checksum FROM def9_migrations WHERE module = ? AND id = ?"
          )
          .get(module, id)
      )
      if (applied && applied.checksum !== checksum) {
        throw new Error(`Migration checksum changed for ${module}/${id}`)
      }

      if (!applied) {
        for (const { sql, parameters } of statements) {
          database.prepare(sql).run(...parameters)
        }
        database
          .prepare(
            "INSERT INTO def9_migrations (module, id, checksum, applied_at) VALUES (?, ?, ?, ?)"
          )
          .run(module, id, checksum, new Date().toISOString())
      }
      database.exec("COMMIT")
      return !applied
    } catch (error) {
      if (database.isTransaction) {
        database.exec("ROLLBACK")
      }
      throw error
    }
  }

  return {
    db,
    async findMany(
      table: string,
      { select, orderBy, limit }: ModelReadOptions
    ) {
      // Def9 has already checked these identifiers against the model schema.
      const fields = sql.join(select.map((column) => sql.id(column)))
      const order = orderBy?.map(
        ([column, direction]) =>
          sql`${sql.id(column)} ${direction === "asc" ? sql`asc` : sql`desc`}`
      )
      const ordering = order?.length ? sql` order by ${sql.join(order)}` : sql``
      const rowLimit = limit === undefined ? sql`` : sql` limit ${limit}`
      const result =
        await sql`select ${fields} from ${sql.id(table)}${ordering}${rowLimit}`.execute(
          db
        )
      return result.rows
    },
    applyMigration,
    migrate(moduleId: string, id: string, definition: unknown) {
      applyMigration(moduleId, { id, ...migrationFileSchema.parse(definition) })
    },
    async close() {
      await db.destroy()
      if (database.isOpen) {
        database.close()
      }
    },
  }
}
