import { appConfigSchema, type AppConfig } from "../app/config.ts"
import { createDatabases, type Databases } from "../app/databases.ts"
import { findDrift } from "../app/drift.ts"
import {
  applyMigrations,
  findMigrations,
  findPending,
  type MigrationSet,
} from "../app/migrations.ts"

/** Opens the config's databases for one task, and closes them whatever happens. */
async function withMigrations<Result>(
  config: AppConfig,
  run: (sets: readonly MigrationSet[], databases: Databases) => Promise<Result>
) {
  appConfigSchema.parse(config)
  const databases = createDatabases(config)
  try {
    await databases.open()
    return await run(
      await findMigrations(process.cwd(), config, databases),
      databases
    )
  } finally {
    for (const { connection } of [...databases.opened].reverse()) {
      await connection.close()
    }
  }
}

/**
 * Lists the migrations that haven't run yet, without changing the database.
 * Call it from the app's root, where its `migrations/` folder is.
 */
export function pendingMigrations(config: AppConfig) {
  return withMigrations(config, (sets) => findPending(sets))
}

/**
 * Describes how the database differs from what its applied migrations make,
 * such as a column someone added by hand. Def9 replays the migrations in a
 * temporary database to find out, and only reads the real one. The result is
 * undefined when no adapter supports it. Call it from the app's root.
 */
export function databaseDrift(config: AppConfig) {
  return withMigrations(config, (sets, databases) => findDrift(databases, sets))
}

/**
 * Applies every pending migration and returns them, without starting the app.
 * `def9 migrate` calls it. Call it from the app's root, where its
 * `migrations/` folder is.
 */
export function applyPendingMigrations(config: AppConfig) {
  return withMigrations(config, async (sets) => {
    const pending = await findPending(sets)
    await applyMigrations(sets)
    return pending
  })
}
