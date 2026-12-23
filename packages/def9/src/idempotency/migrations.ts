import type { Migration, MigrationProvider } from "kysely/migration"

/** Requests that came with an Idempotency-Key, in the database of the module they called. */
export const idempotencyTable = "def9_idempotency_keys"

/** Applied statements never change, so add new migrations instead. */
const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable(idempotencyTable)
        .addColumn("id", "text", (column) => column.primaryKey().notNull())
        .addColumn("run", "text", (column) => column.notNull())
        .addColumn("input", "text", (column) => column.notNull())
        .addColumn("status", "text", (column) => column.notNull())
        .addColumn("saved", "integer", (column) => column.notNull())
        .addColumn("answer", "text")
        .addColumn("startedAt", "integer", (column) => column.notNull())
        .addColumn("expiresAt", "integer", (column) => column.notNull())
        .execute()
      await db.schema
        .createIndex(`${idempotencyTable}_expiresAt`)
        .on(idempotencyTable)
        .column("expiresAt")
        .execute()
    },
    async down(db) {
      await db.schema.dropTable(idempotencyTable).execute()
    },
  },
}

export const idempotencyMigrations: MigrationProvider = {
  getMigrations: async () => migrations,
}
