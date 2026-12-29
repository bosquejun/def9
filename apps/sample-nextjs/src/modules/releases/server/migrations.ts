import { addEntityColumns, type Migration } from "@def9/core/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable("releases")
        .$call(addEntityColumns)
        .addColumn("title", "text", (column) => column.notNull())
        .addColumn("notes", "text", (column) => column.notNull())
        .execute()
    },
  },
}

export default migrations
