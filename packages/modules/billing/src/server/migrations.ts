import { addEntityColumns, type Migration } from "@def9/core/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      const index = (table: string, column: string) =>
        db.schema
          .createIndex(`${table}_${column}_index`)
          .on(table)
          .column(column)
          .execute()

      await db.schema
        .createTable("billing__customers")
        .$call(addEntityColumns)
        .addColumn("ownerId", "text", (column) => column.notNull())
        .addColumn("type", "text", (column) => column.notNull())
        .addColumn("live", "integer", (column) => column.notNull())
        .addColumn("stripeCustomerId", "text", (column) => column.unique())
        .addColumn("name", "text")
        .addColumn("email", "text")
        .addColumn("subscriptionId", "text")
        .addColumn("status", "text")
        .addColumn("productId", "text")
        .addColumn("version", "integer", (column) => column.notNull())
        .addColumn("syncedAt", "text")
        .addUniqueConstraint("billing__customers_ownerId_live", [
          "ownerId",
          "live",
        ])
        .execute()
      await index("billing__customers", "status")
      await index("billing__customers", "productId")
      await index("billing__customers", "email")
      await index("billing__customers", "createdAt")

      await db.schema
        .createTable("billing__subscriptions")
        .$call(addEntityColumns)
        .addColumn("live", "integer", (column) => column.notNull())
        .addColumn("customerId", "text", (column) =>
          column
            .notNull()
            .references("billing__customers.id")
            .onDelete("cascade")
        )
        .addColumn("status", "text", (column) => column.notNull())
        .addColumn("priceId", "text")
        .addColumn("productId", "text")
        .addColumn("interval", "text")
        .addColumn("intervalCount", "integer", (column) => column.notNull())
        .addColumn("amount", "integer")
        .addColumn("currency", "text", (column) => column.notNull())
        .addColumn("startedAt", "text", (column) => column.notNull())
        .addColumn("trialEndsAt", "text")
        .addColumn("periodEndsAt", "text")
        .addColumn("endsAt", "text")
        .addColumn("endedAt", "text")
        .execute()
      await index("billing__subscriptions", "customerId")
      await index("billing__subscriptions", "status")

      await db.schema
        .createTable("billing__invoices")
        .$call(addEntityColumns)
        .addColumn("live", "integer", (column) => column.notNull())
        .addColumn("customerId", "text", (column) =>
          column
            .notNull()
            .references("billing__customers.id")
            .onDelete("cascade")
        )
        .addColumn("number", "text")
        .addColumn("status", "text", (column) => column.notNull())
        .addColumn("total", "integer", (column) => column.notNull())
        .addColumn("amountDue", "integer", (column) => column.notNull())
        .addColumn("currency", "text", (column) => column.notNull())
        .addColumn("issuedAt", "text", (column) => column.notNull())
        .addColumn("dueAt", "text")
        .addColumn("paidAt", "text")
        .addColumn("nextAttemptAt", "text")
        .addColumn("attempts", "integer", (column) => column.notNull())
        .execute()
      await index("billing__invoices", "customerId")
      await index("billing__invoices", "status")
      await index("billing__invoices", "issuedAt")

      await db.schema
        .createTable("billing__events")
        .$call(addEntityColumns)
        .addColumn("live", "integer", (column) => column.notNull())
        .addColumn("type", "text", (column) => column.notNull())
        .addColumn("stripeCustomerId", "text")
        .addColumn("status", "text", (column) => column.notNull())
        .addColumn("source", "text", (column) => column.notNull())
        .addColumn("problem", "text")
        .addColumn("occurredAt", "text", (column) => column.notNull())
        .execute()
      await index("billing__events", "status")
      await index("billing__events", "source")
      await index("billing__events", "stripeCustomerId")
      await index("billing__events", "createdAt")

      await db.schema
        .createTable("billing__state")
        .$call(addEntityColumns)
        .addColumn("value", "text", (column) => column.notNull())
        .execute()
    },
  },
  "0002_search": {
    // The normalized text that search matches. Def9 fills it at startup.
    async up(db) {
      await db.schema
        .alterTable("billing__customers")
        .addColumn("searchText", "text")
        .execute()
    },
  },
}

export default migrations
