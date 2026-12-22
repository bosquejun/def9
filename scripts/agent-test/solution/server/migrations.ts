import { addEntityColumns, type Migration } from "@def9/core/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable("bookmarks")
        .$call(addEntityColumns)
        .addColumn("url", "text", (column) => column.notNull())
        .addColumn("title", "text", (column) => column.notNull())
        .addColumn("ownerId", "text", (column) => column.notNull())
        .addUniqueConstraint("bookmarks_ownerId_url_unique", ["ownerId", "url"])
        .execute()
    },
  },
}
export default migrations
