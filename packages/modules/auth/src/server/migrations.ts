import type { Migration } from "def9/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable("auth__users")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("email", "text", (column) => column.notNull().unique())
        .addColumn("name", "text")
        .addColumn("passwordHash", "text")
        .addColumn("createdAt", "text", (column) => column.notNull())
        .addColumn("updatedAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createTable("auth__sessions")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("userId", "text", (column) =>
          column.notNull().references("auth__users.id").onDelete("cascade")
        )
        .addColumn("expiresAt", "text", (column) => column.notNull())
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createTable("auth__tokens")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("userId", "text", (column) =>
          column.notNull().references("auth__users.id").onDelete("cascade")
        )
        .addColumn("name", "text", (column) => column.notNull())
        .addColumn("tokenHash", "text", (column) => column.notNull().unique())
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
    },
  },
  "0002_token_expiry": {
    async up(db) {
      await db.schema
        .alterTable("auth__tokens")
        .addColumn("expiresAt", "text")
        .execute()
      // Tokens issued before expiry existed get 90 days from now, a fixed
      // value so the migration doesn't depend on the installed options.
      await db
        .updateTable("auth__tokens")
        .set({
          expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
        })
        .where("expiresAt", "is", null)
        .execute()
    },
  },
}

export default migrations
