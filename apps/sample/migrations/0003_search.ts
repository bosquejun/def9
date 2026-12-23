import type { Migration } from "@def9/core/migrations"

const migration: Migration = {
  // The normalized text that search matches. Def9 fills it at startup.
  async up(db) {
    await db.schema
      .alterTable("feedbacks")
      .addColumn("searchText", "text")
      .execute()
  },
}

export default migration
