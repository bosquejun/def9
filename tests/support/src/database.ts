import { createHash, randomUUID } from "node:crypto"
import { join } from "node:path"

import type { DatabaseProvider, Table } from "@def9/core/adapters"
import type { MigrationProvider } from "@def9/core/migrations"
import { postgres, postgresDb, postgresJobs } from "@def9/postgres"
import { sqlite, sqliteDb, sqliteJobs } from "@def9/sqlite"
import { sql, type Kysely } from "kysely"

/** A Postgres server to test on. Suites use SQLite without one. */
export const server = process.env.TEST_POSTGRES_URL
export const onPostgres = Boolean(server)

type Options = {
  /** Keeps the database for as long as the folder. Each call gets an empty one without it. */
  directory?: string
  migrations?: MigrationProvider
}

/** The Postgres schema that holds a folder's database, and the role that owns it. */
export function schemaOf(directory: string) {
  const name = createHash("sha256").update(directory).digest("hex")
  return `test_${name.slice(0, 20)}`
}

/** Runs statements as the server's own user. */
export async function onServer(address: string, ...statements: string[]) {
  const connection = await postgres({ url: address }).open()
  const db = postgresDb(connection)
  try {
    for (const statement of statements) await sql.raw(statement).execute(db)
  } finally {
    await connection.close()
  }
}

/**
 * Gives each folder a schema of its own on the one Postgres server, with a
 * role that may do no more than an app's should.
 */
function postgresIn(
  address: string,
  { directory = randomUUID(), migrations }: Options
): DatabaseProvider {
  const schema = schemaOf(directory)
  const url = new URL(address)
  url.username = schema
  url.password = schema
  url.searchParams.set("options", `-csearch_path=${schema}`)
  const provider = postgres({ url: url.href, migrations, maxConnections: 5 })
  let created: Promise<void> | undefined
  // One statement, and one at a time, since a test may open its database twice at once.
  const create = () =>
    (created ??= onServer(
      address,
      `do $$ begin
        perform pg_advisory_xact_lock(9);
        if not exists (select from pg_roles where rolname = '${schema}') then
          create role ${schema} login password '${schema}';
          create schema ${schema} authorization ${schema};
        end if;
      end $$`
    ))
  return {
    ...provider,
    async open() {
      await create()
      return provider.open()
    },
    async openTemporary() {
      await create()
      return provider.openTemporary!()
    },
  }
}

/** The database that a suite runs on. */
export function testDatabase(options: Options = {}): DatabaseProvider {
  const { directory, migrations } = options
  if (server) return postgresIn(server, options)
  const filename = directory ? join(directory, "app.sqlite") : ":memory:"
  return sqlite({ filename, migrations })
}

export const testJobs = () => (onPostgres ? postgresJobs() : sqliteJobs())

/** An open connection of testDatabase() as Kysely, to look behind Def9's back. */
export const testDb: <Database>(connection: unknown) => Kysely<Database> =
  onPostgres ? postgresDb : sqliteDb

/** Opens testDatabase() without an app. */
export async function openTestDatabase<Database>(directory?: string) {
  const connection = await testDatabase({ directory }).open()
  const { insert, findMany, migrate, pendingMigrations, describeTables } =
    connection
  if (!insert || !findMany || !migrate || !pendingMigrations || !describeTables)
    throw new Error("The adapter leaves out an operation the tests need")
  return {
    ...connection,
    db: testDb<Database>(connection),
    insert,
    findMany: async (...args: Parameters<typeof findMany>) =>
      (await findMany(...args)) as Record<string, unknown>[],
    migrate: async (...args: Parameters<typeof migrate>) => migrate(...args),
    pendingMigrations: async (...args: Parameters<typeof pendingMigrations>) =>
      pendingMigrations(...args),
    describeTables: async (): Promise<readonly Table[]> => describeTables(),
  }
}
