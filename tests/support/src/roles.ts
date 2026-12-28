import { testDb } from "./database.ts"

const migration = "0011_role_tenant"
/** What each table that points at roles holds besides its ID and the role's. */
const holders = {
  auth__role_permissions: ["permission"],
  auth__user_roles: ["userId", "createdAt"],
  auth__api_key_roles: ["keyId", "createdAt"],
}

/**
 * Puts the roles tables back as they were before roles could belong to an
 * organization, with the app's own roles in them, so the next start upgrades
 * them like those of an existing app.
 */
export async function rewindRoleTenants(connection: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Older tables have no types.
  const db = testDb<any>(connection)
  await db.schema
    .createTable("auth__roles_before")
    .addColumn("id", "text", (column) => column.primaryKey().notNull())
    .addColumn("createdAt", "text", (column) => column.notNull())
    .addColumn("updatedAt", "text", (column) => column.notNull())
    .addColumn("name", "text", (column) => column.notNull().unique())
    .execute()
  const kept = ["id", "createdAt", "updatedAt", "name"]
  await db
    .insertInto("auth__roles_before")
    .columns(kept)
    .expression(
      db.selectFrom("auth__roles").select(kept).where("tenantId", "=", "")
    )
    .execute()
  for (const [table, columns] of Object.entries(holders)) {
    let before = db.schema
      .createTable(`${table}_before`)
      .addColumn("id", "text", (column) => column.primaryKey().notNull())
      .addColumn("roleId", "text", (column) =>
        column.notNull().references("auth__roles_before.id").onDelete("cascade")
      )
    for (const name of columns) {
      before = before.addColumn(name, "text", (column) => column.notNull())
    }
    await before.execute()
    const copied = ["id", "roleId", ...columns]
    await db
      .insertInto(`${table}_before`)
      .columns(copied)
      .expression(
        db
          .selectFrom(table)
          .select(copied)
          .where(
            "roleId",
            "in",
            db.selectFrom("auth__roles_before").select("id")
          )
      )
      .execute()
    await db.schema.dropTable(table).execute()
  }
  await db.schema.dropTable("auth__roles").execute()
  for (const table of ["auth__roles", ...Object.keys(holders)]) {
    await db.schema.alterTable(`${table}_before`).renameTo(table).execute()
  }
  // Migrations run in order, so the later one has to be undone as well.
  await db.schema.dropTable("auth__invited_accounts").execute()
  await db
    .deleteFrom("def9_module_auth_migrations")
    .where("name", ">=", migration)
    .execute()
}
