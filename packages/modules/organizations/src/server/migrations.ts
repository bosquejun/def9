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
  "0003_slug": {
    // Names each existing organization in addresses, oldest first.
    async up(db) {
      await db.schema
        .alterTable("organizations__organizations")
        .addColumn("slug", "text")
        .execute()
      const rows = await db
        .selectFrom("organizations__organizations")
        .select(["id", "name"])
        .orderBy("createdAt")
        .orderBy("id")
        .execute()
      const taken = new Set<string>()
      for (const { id, name } of rows) {
        const base =
          id === defaultTenantId
            ? defaultTenantId
            : String(name)
                .normalize("NFKD")
                .replace(/\p{M}/gu, "")
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-+/, "")
                .slice(0, 48)
                .replace(/-+$/, "") || "organization"
        let slug = base
        for (
          let number = 2;
          taken.has(slug) || (slug === defaultTenantId && id !== slug);
          number++
        ) {
          slug = `${base}-${number}`
        }
        taken.add(slug)
        await db
          .updateTable("organizations__organizations")
          .set({ slug })
          .where("id", "=", id)
          .execute()
      }
      await db.schema
        .createIndex("organizations__organizations_slug")
        .unique()
        .on("organizations__organizations")
        .column("slug")
        .execute()
    },
  },
  "0004_logo": {
    async up(db) {
      await db.schema
        .alterTable("organizations__organizations")
        .addColumn("logo", "text")
        .execute()
      // Search finds slugs too from now on, so Def9 fills the text again.
      await db
        .updateTable("organizations__organizations")
        .set({ searchText: null })
        .execute()
    },
  },
  "0005_first_owner": {
    async up(db) {
      await db.schema
        .alterTable("organizations__invites")
        .addColumn("firstOwner", "integer", (column) =>
          column.notNull().defaultTo(0)
        )
        .execute()
    },
  },
  "0006_existing_data": {
    // Says what the default organization is until someone adopts it. A name
    // that someone gave it stays.
    async up(db) {
      const member = await db
        .selectFrom("organizations__members")
        .select("id")
        .where("organizationId", "=", defaultTenantId)
        .limit(1)
        .executeTakeFirst()
      if (member) return
      await db
        .updateTable("organizations__organizations")
        .set({ name: "Existing data", searchText: null })
        .where("id", "=", defaultTenantId)
        .where("name", "=", "Default organization")
        .execute()
    },
  },
  "0007_owner_role": {
    // Owners held auth's system_admin role, inside their organization. Auth
    // has a role for them now, and adds it when the app starts.
    async up(db) {
      for (const table of [
        "organizations__members",
        "organizations__invites",
      ]) {
        await db
          .updateTable(table)
          .set({ roleId: "rol_tenant_owner-built-in" })
          .where("roleId", "=", "rol_system_admin-built-in")
          .execute()
      }
    },
  },
}

export default migrations
