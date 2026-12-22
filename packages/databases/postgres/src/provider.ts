import { defineEnv } from "@def9/core"
import type { DatabaseProvider } from "@def9/core/adapters"
import type { MigrationProvider } from "@def9/core/migrations"
import { Kysely } from "kysely"
import { z } from "zod"

import { openPostgres, openTemporary } from "./connection.ts"

const urlSchema = z
  .string(
    "Set it to your database's address, such as postgres://user:password@localhost:5432/app"
  )
  .refine(
    (value) => /^postgres(ql)?:\/\//.test(value) && URL.canParse(value),
    "Use an address such as postgres://user:password@localhost:5432/app"
  )

/** Environment variables the Postgres provider reads. */
export const postgresEnv = defineEnv({
  DEF9_POSTGRES_URL: urlSchema
    .describe("Address of the Postgres database, with its user and password.")
    .meta({ secret: true }),
})
/** For a config that has the address itself. */
const optionalEnv = defineEnv({
  DEF9_POSTGRES_URL: postgresEnv.schema.shape.DEF9_POSTGRES_URL.optional(),
})

const postgresConnectionSchema = z.object({ db: z.instanceof(Kysely) })
const postgresOptionsSchema = z.strictObject({
  url: urlSchema
    .optional()
    .describe("Address of the database. Defaults to DEF9_POSTGRES_URL."),
  maxConnections: z
    .int()
    .min(1)
    .default(10)
    .describe("Connections the app opens at most. Defaults to 10."),
  migrations: z
    .custom<MigrationProvider>(
      (value) =>
        typeof value === "object" &&
        value !== null &&
        "getMigrations" in value &&
        typeof value.getMigrations === "function"
    )
    .optional()
    .describe(
      "Kysely migration provider that Def9 runs before any module's migrations, in a ledger of its own."
    ),
})

/** Keeps the app's data in Postgres. */
export function postgres(
  options: z.input<typeof postgresOptionsSchema> = {}
): DatabaseProvider {
  const { url, maxConnections, migrations } =
    postgresOptionsSchema.parse(options)
  // Read when it opens, so commands that need no database run without one.
  const address = () => {
    const found = url ?? postgresEnv.values().DEF9_POSTGRES_URL
    if (!found)
      throw new Error("Set DEF9_POSTGRES_URL to your database's address")
    return found
  }
  return {
    env: url ? optionalEnv : postgresEnv,
    ...(migrations && { migrations }),
    openTemporary: async () => openTemporary(address()),
    open: async () => openPostgres(address(), maxConnections),
  }
}

/** The app's connection as a Kysely instance, for queries of your own. */
export function postgresDb<Database>(connection: unknown): Kysely<Database> {
  const { db } = postgresConnectionSchema.parse(connection)
  return db as Kysely<Database>
}
