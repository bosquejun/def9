import { defaultTenantId } from "def9"
import type { Migration } from "def9/migrations"

// Feedback belongs to an organization. Existing feedback goes to the default
// one, which the first organization created takes over.
export default {
  async up(db) {
    await db.schema
      .alterTable("feedbacks")
      .addColumn("tenantId", "text", (column) =>
        column.notNull().defaultTo(defaultTenantId)
      )
      .execute()
    await db.schema
      .createIndex("feedbacks_tenantId_index")
      .on("feedbacks")
      .column("tenantId")
      .execute()
  },
} satisfies Migration
