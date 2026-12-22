import {
  CompiledQuery,
  Kysely,
  PostgresDialect,
  PostgresDriver,
  type DatabaseConnection,
  type PostgresDialectConfig,
  type TransactionSettings,
} from "kysely"
import pg from "pg"

import { CurrentSchemaIntrospector } from "./introspector.ts"
import { sameAsSqlite } from "./plugin.ts"

const connectTimeoutMs = 10_000
/**
 * How long a transaction waits for a row that another one holds. Once that one
 * commits, Postgres refuses this one anyway, so starting again is quicker. It
 * also ends deadlocks, which take Postgres a second to notice.
 */
const lockTimeoutMs = 50

/** Postgres sends 64-bit numbers as text, since some don't fit in a JavaScript number. */
function parseInteger(text: string) {
  const value = Number(text)
  if (!Number.isSafeInteger(value))
    throw new RangeError(`${text} is too large for a JavaScript number`)
  return value
}

/**
 * Limits how long the app's transactions wait for a lock. Migrations have no
 * limit, since an instance waits there for another one to finish them. The
 * limit ends with the transaction, so it works through a connection pooler.
 */
class LimitedDriver extends PostgresDriver {
  override async beginTransaction(
    connection: DatabaseConnection,
    settings: TransactionSettings
  ) {
    if (settings.isolationLevel !== "serializable")
      return super.beginTransaction(connection, settings)
    await connection.executeQuery(
      CompiledQuery.raw(
        `begin isolation level serializable; set local lock_timeout = ${lockTimeoutMs}`
      )
    )
  }
}

class AppDialect extends PostgresDialect {
  readonly #config: PostgresDialectConfig

  constructor(config: PostgresDialectConfig) {
    super(config)
    this.#config = config
  }
  override createDriver() {
    return new LimitedDriver(this.#config)
  }
  override createIntrospector(db: Kysely<unknown>) {
    return new CurrentSchemaIntrospector(db)
  }
}

/** Asks for a connection where new tables are temporary. */
function temporaryUrl(address: string) {
  const url = new URL(address)
  const options = url.searchParams.get("options")
  url.searchParams.set(
    "options",
    [options, "-csearch_path=pg_temp"].filter(Boolean).join(" ")
  )
  return url.href
}

/** Stops a connection pooler from putting temporary tables among the real ones. */
async function requireTemporary(connection: DatabaseConnection) {
  const { rows } = await connection.executeQuery<{ search_path: string }>(
    CompiledQuery.raw("show search_path")
  )
  if (rows[0]?.search_path !== "pg_temp")
    throw new Error(
      "Postgres didn't open a temporary database. Connect to the server directly instead of through a connection pooler."
    )
}

export function openKysely<Database>(
  url: string,
  { max, temporary = false }: { max: number; temporary?: boolean }
) {
  const pool = new pg.Pool({
    connectionString: temporary ? temporaryUrl(url) : url,
    max,
    connectionTimeoutMillis: connectTimeoutMs,
    // A temporary table disappears with its connection.
    ...(temporary && { idleTimeoutMillis: 0 }),
    types: {
      getTypeParser: (type, format) =>
        type === pg.types.builtins.INT8 && format !== "binary"
          ? parseInteger
          : pg.types.getTypeParser(type, format),
    },
  })
  // The server may close a connection at any time. The next query on it fails,
  // and the pool replaces it. Without listeners, Node would stop the app.
  pool.on("error", () => {})
  pool.on("connect", (client) => client.on("error", () => {}))
  return new Kysely<Database>({
    dialect: new AppDialect({
      pool,
      ...(temporary && { onCreateConnection: requireTemporary }),
    }),
    plugins: [sameAsSqlite()],
  })
}
