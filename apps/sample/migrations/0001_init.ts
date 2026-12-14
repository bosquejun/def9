import { addEntityColumns, type Migration } from "def9/migrations"

export default {
  async up(db) {
    await db.schema
      .createTable("feedbacks")
      .$call(addEntityColumns)
      .addColumn("title", "text", (column) => column.notNull())
      .addColumn("votes", "integer", (column) => column.notNull())
      .execute()
  },
} satisfies Migration
