import { createId } from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"

type Database = Parameters<Migration["up"]>[0]

/** The tables that point at roles, as they were when this migration was written. */
const holders = [
  {
    table: "auth__role_permissions",
    owner: undefined,
    columns: ["permission"],
    indexes: { auth__role_permissions_role: "roleId" },
  },
  {
    table: "auth__user_roles",
    owner: ["userId", "auth__users.id"],
    columns: ["createdAt"],
    indexes: {
      auth__user_roles_userId: "userId",
      auth__user_roles_roleId: "roleId",
    },
  },
  {
    table: "auth__api_key_roles",
    owner: ["keyId", "auth__api_keys.id"],
    columns: ["createdAt"],
    indexes: {
      auth__api_key_roles_keyId: "keyId",
      auth__api_key_roles_roleId: "roleId",
    },
  },
] as const

/**
 * Gives each role the organization it belongs to, empty for the app's own, and
 * makes names unique within it. SQLite can't drop the old rule on names, so
 * the table is made again. Dropping it while others point at it would delete
 * their rows, so those are made again first.
 */
export async function addRoleTenants(db: Database) {
  await db.schema
    .createTable("auth__roles_next")
    .$call(addEntityColumns)
    .addColumn("name", "text", (column) => column.notNull())
    .addColumn("tenantId", "text", (column) => column.notNull().defaultTo(""))
    .addUniqueConstraint("auth__roles_tenantId_name", ["tenantId", "name"])
    .execute()
  const kept = ["id", "name", "createdAt", "updatedAt"]
  await db
    .insertInto("auth__roles_next")
    .columns(kept)
    .expression(db.selectFrom("auth__roles").select(kept))
    .execute()

  for (const { table, owner, columns } of holders) {
    let next = db.schema
      .createTable(`${table}_next`)
      .addColumn("id", "text", (column) => column.primaryKey().notNull())
      .addColumn("roleId", "text", (column) =>
        column.notNull().references("auth__roles_next.id").onDelete("cascade")
      )
    if (owner) {
      next = next.addColumn(owner[0], "text", (column) =>
        column.notNull().references(owner[1]).onDelete("cascade")
      )
    }
    for (const name of columns) {
      next = next.addColumn(name, "text", (column) => column.notNull())
    }
    await next.execute()
    const copied = ["id", "roleId", ...(owner ? [owner[0]] : []), ...columns]
    await db
      .insertInto(`${table}_next`)
      .columns(copied)
      .expression(db.selectFrom(table).select(copied))
      .execute()
    await db.schema.dropTable(table).execute()
  }

  await db.schema.dropTable("auth__roles").execute()
  await db.schema
    .alterTable("auth__roles_next")
    .renameTo("auth__roles")
    .execute()
  for (const { table, indexes } of holders) {
    await db.schema.alterTable(`${table}_next`).renameTo(table).execute()
    for (const [name, column] of Object.entries(indexes)) {
      await db.schema.createIndex(name).on(table).column(column).execute()
    }
  }
}

const builtIn = ["rol_system_admin-built-in", "rol_tenant_owner-built-in"]
const memberTables = ["organizations__members", "organizations__invites"]

type Held = { organizationId: string; roleId: string }

/**
 * Members of organizations used to hold the app's own roles. Each organization
 * gets a copy of the ones it uses, so its members keep the access they had.
 * The organizations module may not be installed, or keep its tables elsewhere.
 */
export async function copyRolesIntoOrganizations(db: Database) {
  const tables = (await db.introspection.getTables()).map(({ name }) => name)
  if (!memberTables.every((name) => tables.includes(name))) return
  const read = (table: string): Promise<Held[]> =>
    db
      .selectFrom(table)
      .select(["organizationId", "roleId"])
      .distinct()
      .execute()
  const members = await read("organizations__members")
  const shared = ownerRoles(members)
  const used = new Map(
    [...members, ...(await read("organizations__invites"))]
      .filter(({ roleId }) => !shared.has(roleId))
      .map((held) => [`${held.organizationId}:${held.roleId}`, held])
  )
  const now = new Date().toISOString()
  for (const { organizationId, roleId } of used.values()) {
    const role = await db
      .selectFrom("auth__roles")
      .select("name")
      .where("id", "=", roleId)
      .executeTakeFirst()
    if (!role) continue
    const id = createId("rol")
    await db
      .insertInto("auth__roles")
      .values({
        id,
        name: role.name,
        tenantId: organizationId,
        createdAt: now,
        updatedAt: now,
      })
      .execute()
    const grants = await db
      .selectFrom("auth__role_permissions")
      .select("permission")
      .where("roleId", "=", roleId)
      .execute()
    for (const { permission } of grants) {
      await db
        .insertInto("auth__role_permissions")
        .values({ id: `${id}:${permission}`, roleId: id, permission })
        .execute()
    }
    for (const table of memberTables) {
      await db
        .updateTable(table)
        .set({ roleId: id })
        .where("organizationId", "=", organizationId)
        .where("roleId", "=", roleId)
        .execute()
    }
  }
}

/**
 * The roles that owners hold, which stay shared. An app may have named its own
 * with the `ownerRole` option, which a migration can't read. Every organization
 * with members has an owner, so that role is one they all have in use.
 */
function ownerRoles(members: readonly Held[]) {
  const byOrganization = new Map<string, Set<string>>()
  for (const { organizationId, roleId } of members) {
    const roles = byOrganization.get(organizationId) ?? new Set()
    byOrganization.set(organizationId, roles.add(roleId))
  }
  const organizations = [...byOrganization.values()]
  const standard = organizations.every((roles) =>
    builtIn.some((id) => roles.has(id))
  )
  if (standard) return new Set(builtIn)
  const everywhere = [...organizations[0]].filter((roleId) =>
    organizations.every((roles) => roles.has(roleId))
  )
  return new Set([...builtIn, ...everywhere])
}
