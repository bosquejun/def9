import { addEntityColumns, type Migration } from "@def9/core/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable("changelogs")
        .$call(addEntityColumns)
        .addColumn("title", "text", (column) => column.notNull())
        .execute()
      await db
        .insertInto("changelogs")
        .values({
          id: "seeded_entry_00000001",
          title: "First release",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        })
        .execute()
    },
  },
}

export default migrations
