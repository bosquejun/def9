import { rewindRoleTenants, testDb } from "@def9/test-support"

type Tables = {
  def9_module_auth_migrations: { name: string }
  auth__sessions: {
    id: string
    tokenHash: string
    userId: string
    expiresAt: string
    createdAt: string
  }
  auth__sessions_before: {
    id: string
    userId: string
    expiresAt: string
    createdAt: string
  }
}

/**
 * Puts the sessions table back as it was before the 0007_session_details
 * migration, keyed by the digest of each token, and keeps its sessions.
 */
export async function rewindSessionDetails(connection: unknown) {
  const db = testDb<Tables>(connection)
  // Migrations run in order, so every later one has to be undone as well.
  await rewindRoleTenants(connection)
  await db.schema.dropIndex("auth__api_keys_tenantId").execute()
  await db.schema.alterTable("auth__api_keys").dropColumn("tenantId").execute()
  await db.schema.dropTable("auth__identities").execute()
  await db.schema.alterTable("auth__users").dropColumn("searchText").execute()
  await db
    .deleteFrom("def9_module_auth_migrations")
    .where("name", "in", [
      "0008_search",
      "0009_identities",
      "0010_api_key_tenant",
    ])
    .execute()
  await db.schema
    .createTable("auth__sessions_before")
    .addColumn("id", "text", (column) => column.primaryKey())
    .addColumn("userId", "text", (column) =>
      column.notNull().references("auth__users.id").onDelete("cascade")
    )
    .addColumn("expiresAt", "text", (column) => column.notNull())
    .addColumn("createdAt", "text", (column) => column.notNull())
    .execute()
  const rows = await db.selectFrom("auth__sessions").selectAll().execute()
  for (const { tokenHash, userId, expiresAt, createdAt } of rows) {
    await db
      .insertInto("auth__sessions_before")
      .values({ id: tokenHash, userId, expiresAt, createdAt })
      .execute()
  }
  await db.schema.dropTable("auth__sessions").execute()
  await db.schema
    .alterTable("auth__sessions_before")
    .renameTo("auth__sessions")
    .execute()
  await db.schema
    .createIndex("auth__sessions_user")
    .on("auth__sessions")
    .column("userId")
    .execute()
  await db
    .deleteFrom("def9_module_auth_migrations")
    .where("name", "=", "0007_session_details")
    .execute()
}
