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
  "0003_providers": {
    // Rows say which provider they are from, and customers may share one. SQLite
    // can't drop a unique column, so three tables are made again.
    async up(db) {
      const index = (table: string, column: string) =>
        db.schema
          .createIndex(`${table}_${column}_index`)
          .on(table)
          .column(column)
          .execute()

      await db.schema
        .createTable("billing__customers_next")
        .$call(addEntityColumns)
        .addColumn("ownerId", "text", (column) => column.notNull())
        .addColumn("type", "text", (column) => column.notNull())
        .addColumn("provider", "text", (column) => column.notNull())
        .addColumn("live", "integer", (column) => column.notNull())
        .addColumn("providerCustomerId", "text")
        .addColumn("name", "text")
        .addColumn("email", "text")
        .addColumn("subscriptionId", "text")
        .addColumn("status", "text")
        .addColumn("productId", "text")
        .addColumn("version", "integer", (column) => column.notNull())
        .addColumn("syncedAt", "text")
        .addColumn("searchText", "text")
        .addUniqueConstraint("billing__customers_ownerId_provider_live", [
          "ownerId",
          "provider",
          "live",
        ])
        .execute()
      const kept = [
        "id",
        "createdAt",
        "updatedAt",
        "ownerId",
        "type",
        "live",
        "name",
        "email",
        "subscriptionId",
        "status",
        "productId",
        "version",
        "syncedAt",
        "searchText",
      ]
      await db
        .insertInto("billing__customers_next")
        .columns([...kept, "providerCustomerId", "provider"])
        .expression((query) =>
          query
            .selectFrom("billing__customers")
            .select((select) => [
              ...kept,
              "stripeCustomerId",
              select.val("stripe").as("provider"),
            ])
        )
        .execute()

      await db.schema
        .createTable("billing__subscriptions_next")
        .$call(addEntityColumns)
        .addColumn("provider", "text", (column) => column.notNull())
        .addColumn("live", "integer", (column) => column.notNull())
        .addColumn("customerId", "text", (column) =>
          column
            .notNull()
            .references("billing__customers_next.id")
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
      await db.schema
        .createTable("billing__invoices_next")
        .$call(addEntityColumns)
        .addColumn("provider", "text", (column) => column.notNull())
        .addColumn("live", "integer", (column) => column.notNull())
        .addColumn("customerId", "text", (column) =>
          column
            .notNull()
            .references("billing__customers_next.id")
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
      const copied = {
        billing__subscriptions: [
          "status",
          "priceId",
          "productId",
          "interval",
          "intervalCount",
          "amount",
          "currency",
          "startedAt",
          "trialEndsAt",
          "periodEndsAt",
          "endsAt",
          "endedAt",
        ],
        billing__invoices: [
          "number",
          "status",
          "total",
          "amountDue",
          "currency",
          "issuedAt",
          "dueAt",
          "paidAt",
          "nextAttemptAt",
          "attempts",
        ],
      }
      for (const [table, own] of Object.entries(copied)) {
        const columns = [
          "id",
          "createdAt",
          "updatedAt",
          "live",
          "customerId",
          ...own,
        ]
        await db
          .insertInto(`${table}_next`)
          .columns([...columns, "provider"])
          .expression((query) =>
            query
              .selectFrom(table)
              .select((select) => [
                ...columns,
                select.val("stripe").as("provider"),
              ])
          )
          .execute()
        await db.schema.dropTable(table).execute()
      }
      // Nothing refers to the old customers now, so no row goes with them.
      await db.schema.dropTable("billing__customers").execute()
      for (const table of ["billing__customers", ...Object.keys(copied)]) {
        await db.schema.alterTable(`${table}_next`).renameTo(table).execute()
      }
      await index("billing__customers", "providerCustomerId")
      await index("billing__customers", "status")
      await index("billing__customers", "productId")
      await index("billing__customers", "email")
      await index("billing__customers", "createdAt")
      await index("billing__subscriptions", "customerId")
      await index("billing__subscriptions", "status")
      await index("billing__invoices", "customerId")
      await index("billing__invoices", "status")
      await index("billing__invoices", "issuedAt")

      await db.schema
        .dropIndex("billing__events_stripeCustomerId_index")
        .execute()
      await db.schema
        .alterTable("billing__events")
        .renameColumn("stripeCustomerId", "providerCustomerId")
        .execute()
      await db.schema
        .alterTable("billing__events")
        .addColumn("provider", "text", (column) =>
          column.notNull().defaultTo("stripe")
        )
        .execute()
      await index("billing__events", "providerCustomerId")

      for (const mode of ["live", "test"]) {
        for (const name of ["prices", "portal", "events"]) {
          await db
            .updateTable("billing__state")
            .set({ id: `stripe.${mode}.${name}` })
            .where("id", "=", `${name}.${mode}`)
            .execute()
        }
      }
    },
  },
}

export default migrations
