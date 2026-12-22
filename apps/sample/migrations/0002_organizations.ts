import { defaultTenantId } from "@def9/core"
import type { Migration } from "@def9/core/migrations"

// Feedback belongs to an organization. Existing feedback goes to the default
// one, reserved for explicit adoption.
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
