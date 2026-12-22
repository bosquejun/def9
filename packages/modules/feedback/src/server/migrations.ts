import {
  addEntityColumns,
  addTenantColumn,
  type Migration,
} from "@def9/core/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable("feedbacks")
        .$call(addEntityColumns)
        .$call(addTenantColumn)
        .addColumn("title", "text", (column) => column.notNull())
        .addColumn("votes", "integer", (column) => column.notNull())
        .execute()
      await db.schema
        .createIndex("feedbacks_tenantId_index")
        .on("feedbacks")
        .column("tenantId")
        .execute()
    },
  },
}

export default migrations
