import { createId } from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  addRoleTenants,
  copyRolesIntoOrganizations,
} from "./role-tenant-migration.ts"

const migrations: Record<string, Migration> = {
  "0001_init": {
    async up(db) {
      await db.schema
        .createTable("auth__users")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("email", "text", (column) => column.notNull().unique())
        .addColumn("name", "text")
        .addColumn("passwordHash", "text")
        .addColumn("createdAt", "text", (column) => column.notNull())
        .addColumn("updatedAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createTable("auth__sessions")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("userId", "text", (column) =>
          column.notNull().references("auth__users.id").onDelete("cascade")
        )
        .addColumn("expiresAt", "text", (column) => column.notNull())
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createTable("auth__tokens")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("userId", "text", (column) =>
          column.notNull().references("auth__users.id").onDelete("cascade")
        )
        .addColumn("name", "text", (column) => column.notNull())
        .addColumn("tokenHash", "text", (column) => column.notNull().unique())
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
    },
  },
  "0002_token_expiry": {
    async up(db) {
      await db.schema
        .alterTable("auth__tokens")
        .addColumn("expiresAt", "text")
        .execute()
      // Tokens issued before expiry existed get 90 days from now, a fixed
      // value so the migration doesn't depend on the installed options.
      await db
        .updateTable("auth__tokens")
        .set({
          expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
        })
        .where("expiresAt", "is", null)
        .execute()
    },
  },
  "0003_roles": {
    async up(db) {
      await db.schema
        .createTable("auth__roles")
        .$call(addEntityColumns)
        .addColumn("name", "text", (column) => column.notNull().unique())
        .execute()
      await db.schema
        .createTable("auth__permissions")
        .addColumn("name", "text", (column) => column.primaryKey())
        .addColumn("firstSeenAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createTable("auth__role_permissions")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("roleId", "text", (column) =>
          column.notNull().references("auth__roles.id").onDelete("cascade")
        )
        .addColumn("permission", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createIndex("auth__role_permissions_role")
        .on("auth__role_permissions")
        .column("roleId")
        .execute()
      await db.schema
        .createTable("auth__user_roles")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("userId", "text", (column) =>
          column.notNull().references("auth__users.id").onDelete("cascade")
        )
        .addColumn("roleId", "text", (column) =>
          column.notNull().references("auth__roles.id").onDelete("cascade")
        )
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
      for (const column of ["userId", "roleId"]) {
        await db.schema
          .createIndex(`auth__user_roles_${column}`)
          .on("auth__user_roles")
          .column(column)
          .execute()
      }
      await db.schema
        .createTable("auth__setup")
        .addColumn("id", "text", (column) => column.primaryKey())
        .addColumn("tokenHash", "text", (column) => column.notNull())
        .addColumn("expiresAt", "text")
        .execute()
      const now = new Date().toISOString()
      // Literal values, so an applied migration never changes with the code.
      await db
        .insertInto("auth__roles")
        .values({
          id: "rol_system_admin-built-in",
          name: "system_admin",
          createdAt: now,
          updatedAt: now,
        })
        .execute()
    },
  },
  "0004_password_resets": {
    async up(db) {
      await db.schema
        .createTable("auth__password_resets")
        .addColumn("id", "text", (column) =>
          column
            .primaryKey()
            .notNull()
            .references("auth__users.id")
            .onDelete("cascade")
        )
        .addColumn("tokenHash", "text", (column) => column.notNull().unique())
        .addColumn("issuedBy", "text", (column) => column.notNull())
        .addColumn("expiresAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createIndex("auth__sessions_user")
        .on("auth__sessions")
        .column("userId")
        .execute()
    },
  },
  "0005_api_keys": {
    async up(db) {
      await db.schema
        .alterTable("auth__tokens")
        .renameTo("auth__api_keys")
        .execute()
      await db.schema
        .alterTable("auth__api_keys")
        .renameColumn("tokenHash", "keyHash")
        .execute()
      // IDs change prefix from tok_ to key_. The keys themselves keep working.
      await db
        .updateTable("auth__api_keys")
        .set((eb) => ({
          id: eb.cast<string>(
            eb(
              eb.val("key_"),
              "||",
              eb.fn<string>("substr", ["id", eb.val(5)])
            ),
            "text"
          ),
        }))
        .execute()
    },
  },
  "0006_app_api_keys": {
    async up(db) {
      // Earlier keys acted as the user who made them. They are dropped rather
      // than converted, because nobody chose which roles they should have.
      await db.schema.dropTable("auth__api_keys").execute()
      await db.schema
        .createTable("auth__api_keys")
        .addColumn("id", "text", (column) => column.primaryKey().notNull())
        .addColumn("name", "text", (column) => column.notNull())
        .addColumn("createdBy", "text", (column) => column.notNull())
        .addColumn("keyHash", "text", (column) => column.notNull().unique())
        .addColumn("expiresAt", "text", (column) => column.notNull())
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
      await db.schema
        .createTable("auth__api_key_roles")
        .addColumn("id", "text", (column) => column.primaryKey().notNull())
        .addColumn("keyId", "text", (column) =>
          column.notNull().references("auth__api_keys.id").onDelete("cascade")
        )
        .addColumn("roleId", "text", (column) =>
          column.notNull().references("auth__roles.id").onDelete("cascade")
        )
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
      for (const column of ["keyId", "roleId"]) {
        await db.schema
          .createIndex(`auth__api_key_roles_${column}`)
          .on("auth__api_key_roles")
          .column(column)
          .execute()
      }
    },
  },
  "0007_session_details": {
    async up(db) {
      // Sessions were keyed by the digest of their token. They get a public
      // ID, so a person can list and end them without seeing the digest.
      await db.schema
        .createTable("auth__sessions_next")
        .addColumn("id", "text", (column) => column.primaryKey().notNull())
        .addColumn("tokenHash", "text", (column) => column.notNull().unique())
        .addColumn("userId", "text", (column) =>
          column.notNull().references("auth__users.id").onDelete("cascade")
        )
        .addColumn("ip", "text")
        .addColumn("userAgent", "text")
        .addColumn("lastSeenAt", "text", (column) => column.notNull())
        .addColumn("expiresAt", "text", (column) => column.notNull())
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
      const rows = await db
        .selectFrom("auth__sessions")
        .select(["id", "userId", "expiresAt", "createdAt"])
        .execute()
      for (const row of rows) {
        await db
          .insertInto("auth__sessions_next")
          .values({
            id: createId("ses"),
            tokenHash: row.id,
            userId: row.userId,
            lastSeenAt: row.createdAt,
            expiresAt: row.expiresAt,
            createdAt: row.createdAt,
          })
          .execute()
      }
      await db.schema.dropTable("auth__sessions").execute()
      await db.schema
        .alterTable("auth__sessions_next")
        .renameTo("auth__sessions")
        .execute()
      await db.schema
        .createIndex("auth__sessions_user")
        .on("auth__sessions")
        .column("userId")
        .execute()
    },
  },
  "0008_search": {
    // The normalized text that search matches. Def9 fills it at startup.
    async up(db) {
      await db.schema
        .alterTable("auth__users")
        .addColumn("searchText", "text")
        .execute()
    },
  },
  "0009_identities": {
    async up(db) {
      await db.schema
        .createTable("auth__identities")
        .addColumn("id", "text", (column) => column.primaryKey().notNull())
        .addColumn("userId", "text", (column) =>
          column.notNull().references("auth__users.id").onDelete("cascade")
        )
        .addColumn("provider", "text", (column) => column.notNull())
        .addColumn("providerUserId", "text", (column) => column.notNull())
        .addColumn("email", "text")
        .addColumn("createdAt", "text", (column) => column.notNull())
        .addUniqueConstraint("auth__identities_provider_providerUserId", [
          "provider",
          "providerUserId",
        ])
        .execute()
      await db.schema
        .createIndex("auth__identities_userId")
        .on("auth__identities")
        .column("userId")
        .execute()
    },
  },
  "0010_api_key_tenant": {
    // Keys that exist belong to the app, which an empty value stands for.
    async up(db) {
      await db.schema
        .alterTable("auth__api_keys")
        .addColumn("tenantId", "text", (column) =>
          column.notNull().defaultTo("")
        )
        .execute()
      await db.schema
        .createIndex("auth__api_keys_tenantId")
        .on("auth__api_keys")
        .column("tenantId")
        .execute()
    },
  },
  "0011_role_tenant": {
    async up(db) {
      await addRoleTenants(db)
      await copyRolesIntoOrganizations(db)
    },
  },
  "0012_invited_accounts": {
    async up(db) {
      await db.schema
        .createTable("auth__invited_accounts")
        .addColumn("id", "text", (column) => column.primaryKey().notNull())
        .addColumn("inviteHash", "text", (column) => column.notNull().unique())
        .addColumn("createdAt", "text", (column) => column.notNull())
        .execute()
    },
  },
}

export default migrations
