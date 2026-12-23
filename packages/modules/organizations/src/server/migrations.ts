import { defaultTenantId } from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable("organizations__organizations")
        .$call(addEntityColumns)
        .addColumn("name", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createTable("organizations__members")
        .$call(addEntityColumns)
        .addColumn("organizationId", "text", (column) =>
          column
            .notNull()
            .references("organizations__organizations.id")
            .onDelete("cascade")
        )
        .addColumn("userId", "text", (column) => column.notNull())
        .addColumn("roleId", "text", (column) => column.notNull())
        .addColumn("email", "text")
        .addColumn("name", "text")
        .addUniqueConstraint("organizations__members_organizationId_userId", [
          "organizationId",
          "userId",
        ])
        .execute()
      await db.schema
        .createIndex("organizations__members_userId_index")
        .on("organizations__members")
        .column("userId")
        .execute()
      await db.schema
        .createTable("organizations__invites")
        .$call(addEntityColumns)
        .addColumn("organizationId", "text", (column) =>
          column
            .notNull()
            .references("organizations__organizations.id")
            .onDelete("cascade")
        )
        .addColumn("tokenHash", "text", (column) => column.notNull().unique())
        .addColumn("roleId", "text", (column) => column.notNull())
        .addColumn("createdBy", "text", (column) => column.notNull())
        .addColumn("expiresAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createIndex("organizations__invites_organizationId_index")
        .on("organizations__invites")
        .column("organizationId")
        .execute()
      // Rows a single-tenant app stored belong to the default tenant. The
      // app reserves it until an authorized person explicitly adopts it.
      const now = new Date().toISOString()
      await db
        .insertInto("organizations__organizations")
        .values({
          id: defaultTenantId,
          name: "Default organization",
          createdAt: now,
          updatedAt: now,
        })
        .execute()
    },
  },
  "0002_search": {
    // The normalized text that search matches. Def9 fills it at startup.
    async up(db) {
      await db.schema
        .alterTable("organizations__organizations")
        .addColumn("searchText", "text")
        .execute()
    },
  },
}

export default migrations
