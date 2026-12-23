import type { Migration } from "@def9/core/migrations"

export const baseline: Migration = {
  async up(db) {
    await db.schema
      .createTable("feedback__items")
      .addColumn("title", "text", (column) => column.notNull())
      .execute()
    await db
      .insertInto("feedback__items")
      .values({ title: "Submitted" })
      .execute()
  },
}
export const baselineProvider = {
  async getMigrations() {
    return { "0001_init": baseline }
  },
}
