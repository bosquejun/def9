import { addEntityColumns, type Migration } from "@def9/core/migrations"

const migrations: Record<string, Migration> = {
  "0001_usage": {
    async up(db) {
      await db.schema
        .createTable("admin__usage")
        .$call(addEntityColumns)
        .addColumn("shares", "integer", (column) => column.notNull())
        .addColumn("reporterId", "text", (column) => column.notNull())
        .execute()
    },
  },
}

export default migrations
