import { z } from "zod"

import { compareTables } from "../schema/drift.ts"
import { tableSchema } from "../schema/tables.ts"
import type { Databases } from "./databases.ts"
import {
  applyMigrations,
  findPending,
  type MigrationSet,
} from "./migrations.ts"
import { databaseConnectionSchema } from "./providers.ts"

const tablesSchema = z.array(tableSchema)

/** Keeps the migrations a database has already run, on another connection. */
async function appliedOn(
  sets: readonly MigrationSet[],
  database: MigrationSet["database"]
) {
  const applied: MigrationSet[] = []
  for (const set of sets) {
    const pending = new Set((await findPending([set])).map(({ name }) => name))
    const migrations = Object.fromEntries(
      Object.entries(await set.provider.getMigrations()).filter(
        ([name]) => !pending.has(name)
      )
    )
    if (!Object.keys(migrations).length) continue
    applied.push({
      ...set,
      database,
      provider: { getMigrations: async () => migrations },
    })
  }
  return applied
}

/**
 * Lists how the databases differ from what their applied migrations make, by
 * replaying those migrations in a temporary database. Only reads the real
 * one. Databases whose adapter can't do this are skipped, and the result is
 * undefined when none could be compared.
 */
export async function findDrift(
  databases: Pick<Databases, "opened">,
  sets: readonly MigrationSet[]
) {
  let drift: string[] | undefined
  for (const { provider, connection } of databases.opened) {
    if (!provider.openTemporary || !connection.describeTables) continue
    const own = sets.filter(({ database }) => database === connection)
    const temporary = databaseConnectionSchema.parse(
      await provider.openTemporary()
    )
    try {
      await applyMigrations(await appliedOn(own, temporary))
      const differences = compareTables(
        tablesSchema.parse(await connection.describeTables()),
        tablesSchema.parse((await temporary.describeTables?.()) ?? [])
      )
      drift = [...(drift ?? []), ...differences]
    } finally {
      await temporary.close()
    }
  }
  return drift
}
